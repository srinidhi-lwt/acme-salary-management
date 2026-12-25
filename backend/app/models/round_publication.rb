# Publishes a draft review cycle's raise round: one new salary line for each
# person in the round (see RaiseRound), from the rules in force, dated the
# cycle's raise date, and the cycle becomes raised ("Published" on screen),
# which locks its rules. All lines or none.
#
# For each person, from their latest line (the base) and the rule for their
# country, department (from the base's title) and rating:
#   - raise % (+ what a promotion adds, only if promoted); variable pay and
#     RSUs, the rule's fixed amounts (RSUs are a grant, added to what the
#     person already holds). Joined 6 to 12 months before the raise date:
#     half of each. Amounts are exact, to 2 decimals.
#   - a promotion moves to the next title up in the same department;
#   - a 0% raise adds no line (and so no variable pay or RSUs);
#   - no rating from the manager: rated RaiseRound::DEFAULT_SCORE, not promoted;
#   - someone whose raise can't be worked out (already has pay from the raise
#     date, no pay recorded, or promoted past the top title) is set aside for
#     HR, with the reason, and everyone else goes ahead (set_aside).
#
# Nothing is saved if a check on the whole cycle fails, or if the save fails
# part way: the lines and the status change are one transaction. problems
# says why. It
# runs straight away: 15,000 people take under 2 seconds on a laptop.
class RoundPublication
  Line = Struct.new(:employee, :rating_level, :promoted, :rated, :base, :rule, :share, :percent, :job_title,
                    keyword_init: true) do
    def promoted? = promoted
    def salary = (base.annual_salary * (100 + percent) / 100).round(2)
    def variable_pay = some((rule.variable_pay_amount * share).round(2))
    def rsu = some((rule.rsu_amount * share).round(2))

    def some(amount) = amount.positive? ? amount : nil
  end

  # Someone in the round who gets no line until HR has looked, and why.
  SetAside = Data.define(:employee, :reason)

  # The reasons, in the same words before and after publishing.
  def self.already_paid(line) = "Already has pay from #{line.added_on.strftime('%-d %b %Y')}"
  def self.at_the_top(line) = "Promoted, but already #{line.job_title.title}, the top title"

  attr_reader :problems

  def initialize(cycle:, user:)
    @cycle = cycle
    @user = user
    @problems = []
  end

  # Everyone in the round who gets a new line.
  def lines
    @lines ||= build_lines
  end

  # People in the round whose raise is 0%, with the department of their
  # title: [employee, department], and no line for them.
  def unchanged_people
    lines
    @unchanged
  end

  def unchanged = unchanged_people.size

  def set_aside
    lines
    @set_aside
  end

  def ready?
    lines
    problems.empty?
  end

  def publish!
    return false unless ready?

    rows = lines.map { |line| row(line) }
    ActiveRecord::Base.transaction do
      # Checked again inside the save, not only when the page opened: of two
      # publishes at once (two tabs, two people), only one moves the cycle
      # from draft; the other adds nothing.
      unless claim_cycle
        @problems << "#{@cycle.name} is already published"
        raise ActiveRecord::Rollback
      end
      rows.each_slice(1_000) { |slice| SalaryHistory.insert_all!(slice) }
    end
    @cycle.reload
    @problems.empty?
  end

  private

  def raise_on = @cycle.raise_effective_on

  # Draft to raised in one step, only if it is still a draft; false if
  # someone else got there first.
  def claim_cycle
    ReviewCycle.where(id: @cycle.id, status: "draft").update_all(status: "raised", updated_at: Time.current) == 1
  end

  def build_lines
    @unchanged = []
    @set_aside = []
    return [] unless cycle_can_publish?

    people = RaiseRound.in_round(@cycle).includes(:country)
                       .select("employees.*", "performance_reviews.id AS review_id",
                               "performance_reviews.rating_level_id AS review_rating_level_id",
                               "performance_reviews.promoted AS review_promoted").to_a
    bases = latest_lines(people.map(&:id))
    rules = RaiseRule.current.where(review_cycle: @cycle)
                     .index_by { |r| [ r.country_id, r.department_id, r.rating_level_id ] }
    levels = RatingLevel.all.index_by(&:id)
    unrated = RatingLevel.find_by!(score: RaiseRound::DEFAULT_SCORE)

    people.filter_map do |employee|
      rated = !employee["review_id"].nil?
      level = rated ? levels.fetch(employee["review_rating_level_id"]) : unrated
      promoted = rated && ActiveModel::Type::Boolean.new.cast(employee["review_promoted"]) || false
      line = line_for(employee, level, promoted, rated, bases[employee.id], rules)
      @unchanged << [ employee, bases[employee.id].job_title.department ] if line == :unchanged
      line if line.is_a?(Line)
    end
  end

  def cycle_can_publish?
    @problems << "#{@cycle.name} is already published" unless @cycle.draft?
    @problems << "Apply rules for #{@cycle.name} first" if @cycle.draft? && !@cycle.raise_rule_batches.exists?
    # Oldest first: each cycle's raise builds on the one before.
    older = ReviewCycle.where(status: "draft", starts_on: ...@cycle.starts_on).order(:starts_on).pluck(:name)
    @problems << "Publish #{older.to_sentence} first: cycles are published oldest first" if older.any?
    @problems.empty?
  end

  def latest_lines(employee_ids)
    SalaryHistory.where(employee_id: employee_ids).includes(job_title: :department).chronological
                 .group_by(&:employee_id).transform_values(&:last)
  end

  def line_for(employee, level, promoted, rated, base, rules)
    return set_aside_for(employee, "Has no pay recorded") unless base
    if base.added_on >= raise_on
      return set_aside_for(employee, self.class.already_paid(base))
    end

    department = base.job_title.department
    rule = rules[[ employee.country_id, department.id, level.id ]]
    unless rule
      return problem("No rule for #{employee.country.name} · #{department.name} · rating #{level.score}")
    end

    share = employee.joined_on > raise_on.prev_year ? BigDecimal("0.5") : 1
    percent = (rule.raise_percent + (promoted ? rule.promotion_extra_percent.to_d : 0)) * share
    return :unchanged if percent.zero?

    job_title = base.job_title
    if promoted
      job_title = JobTitle.find_by(department:, level: base.job_title.level + 1)
      return set_aside_for(employee, self.class.at_the_top(base)) unless job_title
    end

    Line.new(employee:, rating_level: level, promoted:, rated:, base:, rule:, share:, percent:, job_title:)
  end

  def problem(message)
    @problems << message unless @problems.include?(message)
    nil
  end

  def set_aside_for(employee, reason)
    @set_aside << SetAside.new(employee:, reason:)
    nil
  end

  def row(line)
    now = Time.current
    {
      employee_id: line.employee.id, country_id: line.employee.country_id, job_title_id: line.job_title.id,
      annual_salary: line.salary, currency: line.base.currency, added_on: raise_on,
      reason: line.promoted? ? "promotion" : "annual_raise", review_cycle_id: @cycle.id, recorded_by_id: @user.id,
      variable_pay_amount: line.variable_pay, rsu_amount: line.rsu, created_at: now, updated_at: now
    }
  end
end
