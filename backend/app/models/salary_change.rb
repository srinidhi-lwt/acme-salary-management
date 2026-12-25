# Records a change to someone's pay by adding one salary history line; no
# earlier line is changed. If any rule fails, nothing is saved.
#
# After joining, a change is an annual raise, a promotion or a correction:
#   - it applies from the 1st of a month, from 2 months back to 3 months
#     ahead, and never before the latest line. A line dated after today is
#     upcoming: today's salary stays the line before it until its date;
#   - while a change is upcoming, the only thing to record is a correction
#     to it, from the same month;
#   - raises and promotions HR records can add up to 30% in any 12 months
#     (raises from an appraisal cycle don't count); a correction is within
#     30% either way, and is the only way pay goes down;
#   - a promotion moves to a higher title in the same department.
class SalaryChange
  include ActiveModel::Model
  include ActiveModel::Attributes

  # What HR can record after joining. Adjustment is no longer offered; old
  # adjustment lines stay in the history as saved.
  CHANGE_REASONS = %w[annual_raise promotion correction].freeze
  MAX_CHANGE_PERCENT = 30
  # The 30% covers every raise recorded by hand in this many months.
  LIMIT_MONTHS = 12
  MONTHS_BACK = 2
  MONTHS_AHEAD = 3

  attribute :annual_salary, :integer
  attribute :added_on, :date
  attribute :reason, :string
  attribute :note, :string

  # recorded_by: the user saving the change, for the audit trail.
  attr_accessor :employee, :job_title, :recorded_by
  attr_reader :line
  attr_writer :today

  def today = @today || Date.current

  # The person's latest line, upcoming or not: a new line follows it.
  def self.latest_line(employee) = SalaryHistory.where(employee_id: employee.id).chronological.last

  # The months a change can apply from (their 1st days), newest first: from
  # 2 months back to 3 ahead, not before the latest line. While a change is
  # upcoming, only its own month, to correct it.
  def self.months_for(employee, today: Date.current)
    latest = latest_line(employee)&.added_on or return []
    return [ latest ] if latest > today

    after_latest = latest.day == 1 ? latest : latest.next_month.beginning_of_month
    first = [ after_latest, today.beginning_of_month.months_ago(MONTHS_BACK) ].max
    (first..today.beginning_of_month.months_since(MONTHS_AHEAD)).select { |day| day.day == 1 }.reverse
  end

  # What the form can offer: only a correction once an exit is recorded or
  # while a change is upcoming.
  def self.reasons_for(employee, today: Date.current)
    upcoming = latest_line(employee)&.added_on&.after?(today)
    employee.leaving? || upcoming ? %w[correction] : CHANGE_REASONS
  end

  # How much the raises recorded by hand in the 12 months before a day have
  # already multiplied pay by: 1 = none, 1.3 = the whole limit. Lines from an
  # appraisal cycle don't count. A raise counts as corrected: the corrections
  # right after it replace its amount.
  def self.recent_growth(lines, added_on)
    window_start = added_on.months_ago(LIMIT_MONTHS)
    lines.each_with_index.reduce(1r) do |growth, (line, at)|
      next growth unless at.positive? && line.added_on > window_start && by_hand?(line)

      settled = lines[(at + 1)..].take_while { |later| later.reason == "correction" }.last || line
      growth * [ settled.annual_salary.to_r / lines[at - 1].annual_salary.to_r, 1r ].max
    end
  end

  def self.by_hand?(line) = line.review_cycle_id.nil? && line.reason.in?(%w[annual_raise promotion adjustment])

  # The most a raise or promotion can be from each month the form offers.
  def self.highest_by_month(employee, today: Date.current)
    lines = SalaryHistory.where(employee_id: employee.id).chronological.to_a
    months_for(employee, today:).to_h do |month|
      [ month, pay_range(lines.last.annual_salary, "annual_raise", growth: recent_growth(lines, month)).last ]
    end
  end

  # The pay a change can be: [lowest, highest], from the current pay.
  # growth: what recent raises have used of the limit (recent_growth).
  def self.pay_range(current_pay, reason, growth: 1r)
    # HR types whole amounts; today's pay may have decimals after a round.
    pay = current_pay.to_d
    highest = (pay.to_r * (100 + MAX_CHANGE_PERCENT) / 100 / growth).floor
    lowest = reason == "correction" ? (pay * (100 - MAX_CHANGE_PERCENT) / 100).ceil : pay.floor + 1
    [ lowest, highest ]
  end

  validates :employee, :added_on, :recorded_by, presence: true
  validates :reason, inclusion: { in: SalaryHistory::REASONS }
  validates :annual_salary, numericality: { only_integer: true, greater_than: 0 }
  validates :note, presence: { message: "is needed for an adjustment or a correction" },
                   if: -> { reason.in?(SalaryHistory::REASONS_NEEDING_NOTE) }
  validate :follows_the_rules, if: -> { employee && added_on && reason.in?(SalaryHistory::REASONS) }

  def save
    return false unless valid?

    employee.with_lock do
      @line = employee.salary_histories.create!(
        country: employee.country,
        currency: employee.country.currency,
        job_title: new_job_title,
        annual_salary:, added_on:, reason:, note: note.presence, recorded_by:
      )
    end
    true
  end

  private

  # The line the change follows: the latest one, which may be upcoming.
  def current = @current ||= self.class.latest_line(employee)
  def upcoming? = current.added_on > today
  def new_job_title = job_title || current&.job_title

  def follows_the_rules
    if employee.leaving? && reason != "correction"
      errors.add(:base, "#{employee.full_name} is on notice or has left; only a correction can be recorded")
    elsif current && upcoming? && reason != "correction"
      errors.add(:base, "#{employee.full_name} already has a change from #{day(current.added_on)} coming up; " \
                        "only a correction to it can be recorded")
    elsif reason == "joining"
      joining_rules
    elsif current.nil?
      errors.add(:reason, "must be joining for the first salary")
    else
      change_rules
    end
  end

  def joining_rules
    errors.add(:reason, "joining can only be the first salary") if current
    errors.add(:job_title, "is needed for the first salary") unless job_title
    errors.add(:added_on, "must be the joining date") unless added_on == employee.joined_on
  end

  def change_rules
    unless reason.in?(CHANGE_REASONS)
      errors.add(:reason, "adjustment is no longer used: record a correction instead")
      return
    end
    date_rules

    case reason
    when "promotion"
      promotion_title
      must_increase
    when "annual_raise"
      errors.add(:job_title, "can only change with a promotion or a correction") if job_title && job_title != current.job_title
      must_increase
    when "correction"
      within_range
      must_differ_in_something
    end
  end

  def date_rules
    this_month = today.beginning_of_month
    errors.add(:added_on, "must be the 1st of a month") unless added_on.day == 1
    if upcoming? && added_on != current.added_on
      errors.add(:added_on, "must be #{day(current.added_on)}, to correct the change coming up then")
    elsif added_on >= this_month.months_since(MONTHS_AHEAD + 1)
      errors.add(:added_on, "can be at most #{MONTHS_AHEAD} months ahead")
    elsif added_on < this_month.months_ago(MONTHS_BACK)
      errors.add(:added_on, "can be at most #{MONTHS_BACK} months back")
    end
    errors.add(:added_on, "can't be before the current salary's date") if added_on < current.added_on
  end

  def promotion_title
    if job_title.nil? || !job_title.senior_to?(current.job_title)
      errors.add(:job_title, "must be more senior for a promotion")
    elsif job_title.department_id != current.job_title.department_id
      errors.add(:job_title, "must be in the same department for a promotion")
    end
  end

  def must_increase
    if annual_salary.to_i <= current.annual_salary
      errors.add(:annual_salary, "must be more than the current salary")
    else
      within_range
    end
  end

  def within_range
    growth = reason == "correction" ? 1r : self.class.recent_growth(employee.salary_histories.chronological.to_a, added_on)
    lowest, highest = self.class.pay_range(current.annual_salary, reason, growth:)
    return if annual_salary.to_i.between?(lowest, highest)

    errors.add(:annual_salary, range_message(growth, lowest, highest))
  end

  def range_message(growth, lowest, highest)
    if reason == "correction"
      "must be within #{MAX_CHANGE_PERCENT}% of the current salary: #{money(lowest)} to #{money(highest)}"
    elsif highest < lowest
      "can't go up from then: raises in the last #{LIMIT_MONTHS} months already add up to #{MAX_CHANGE_PERCENT}%"
    elsif growth > 1
      "can be at most #{money(highest)}: raises in the last #{LIMIT_MONTHS} months can add up to #{MAX_CHANGE_PERCENT}%"
    else
      "can be at most #{MAX_CHANGE_PERCENT}% more than the current salary: up to #{money(highest)}"
    end
  end

  def day(date) = date.strftime("%-d %b %Y")
  def money(amount) = "#{current.currency} #{ActiveSupport::NumberHelper.number_to_delimited(amount)}"

  def must_differ_in_something
    return unless annual_salary == current.annual_salary && new_job_title == current.job_title

    errors.add(:base, "A correction must change the salary or the job title")
  end
end
