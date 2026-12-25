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

  # Rated people in the round who got no line because of a 0% raise:
  # [employee, department of their title before the raise].
  def unchanged_people
    without_a_line.filter_map { |employee, base, reason| [ employee, base.job_title.department ] unless reason }
  end

  # Rated people publishing set aside for HR, and why.
  def set_aside
    without_a_line.filter_map { |employee, _, reason| RoundPublication::SetAside.new(employee:, reason:) if reason }
  end

  # Who published it and when: the person who recorded its lines.
  def published_by = saved_lines.first&.recorded_by&.name
  def published_at = saved_lines.first&.created_at

  private

  def saved_lines
    @saved_lines ||= SalaryHistory.where(review_cycle: @cycle)
                                  .includes(:recorded_by, employee: :country, job_title: :department).order(:id).to_a
  end

  # Rated people in the round with no line: [employee, the line they had when
  # it was published, why they were set aside (nil: a 0% raise)].
  def without_a_line
    @without_a_line ||= begin
      people = RaiseRound.in_round(@cycle).where.not(id: saved_lines.map(&:employee_id))
                         .select("employees.*", "performance_reviews.promoted AS review_promoted").includes(:country).to_a
      had = SalaryHistory.where(employee_id: people.map(&:id))
      # Pay recorded since publishing says nothing about how it went.
      had = had.where(id: ...saved_lines.first.id) if saved_lines.any?
      bases = had.includes(job_title: :department).chronological.group_by(&:employee_id).transform_values(&:last)
      people.map { |employee| [ employee, bases[employee.id], set_aside_reason(employee, bases[employee.id]) ] }
    end
  end

  def set_aside_reason(employee, base)
    return "Has no pay recorded" unless base
    return RoundPublication.already_paid(base) if base.added_on >= @cycle.raise_effective_on

    top = JobTitle.where(department_id: base.job_title.department_id).maximum(:level)
    RoundPublication.at_the_top(base) if employee["review_promoted"] && base.job_title.level == top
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
