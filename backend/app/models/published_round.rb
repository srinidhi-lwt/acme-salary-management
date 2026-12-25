# What a published cycle's raise round added, read back from the pay lines
# it saved (never worked out again from the rules), in the same shape as
# RoundPublication's preview, so the screen shows both the same way:
# lines, unchanged_people and problems (always none).
class PublishedRound
  Line = Struct.new(:employee, :rating_level, :rated, :base, :share, :saved, keyword_init: true) do
    def promoted? = saved.reason == "promotion"
    def job_title = saved.job_title
    def salary = saved.annual_salary
    def variable_pay = saved.variable_pay_amount
    def rsu = saved.rsu_amount
    def percent = ((salary / base.annual_salary - 1) * 100).round(2)
  end

  def initialize(cycle)
    @cycle = cycle
  end

  def problems = []

  def lines
    @lines ||= build_lines
  end

  # Rated people in the round who got no line (a 0% raise):
  # [employee, department of their title before the raise].
  def unchanged_people
    @unchanged_people ||= begin
      people = RaiseRound.in_round(@cycle).where.not(id: saved_lines.map(&:employee_id)).includes(:country).to_a
      bases = SalaryHistory.where(employee_id: people.map(&:id), added_on: ...@cycle.raise_effective_on)
                           .includes(job_title: :department).chronological.group_by(&:employee_id).transform_values(&:last)
      people.filter_map { |employee| [ employee, bases[employee.id].job_title.department ] if bases[employee.id] }
    end
  end

  # Who published it and when: the person who recorded its lines.
  def published_by = saved_lines.first&.recorded_by&.name
  def published_at = saved_lines.first&.created_at

  private

  def saved_lines
    @saved_lines ||= SalaryHistory.where(review_cycle: @cycle)
                                  .includes(:recorded_by, employee: :country, job_title: :department).order(:id).to_a
  end

  def build_lines
    histories = SalaryHistory.where(employee_id: saved_lines.map(&:employee_id)).chronological.group_by(&:employee_id)
    reviews = PerformanceReview.where(review_cycle: @cycle).includes(:rating_level).index_by(&:employee_id)
    unrated = RatingLevel.find_by!(score: RaiseRound::DEFAULT_SCORE)
    half_after = @cycle.raise_effective_on.prev_year

    saved_lines.filter_map do |saved|
      history = histories.fetch(saved.employee_id)
      at = history.index { |line| line.id == saved.id }
      next unless at&.positive?

      review = reviews[saved.employee_id]
      Line.new(employee: saved.employee, rating_level: review&.rating_level || unrated, rated: !review.nil?,
               base: history[at - 1], share: saved.employee.joined_on > half_after ? BigDecimal("0.5") : 1, saved:)
    end
  end
end
