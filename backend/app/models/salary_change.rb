# Records a change to someone's pay by adding one salary history line; no
# earlier line is changed. If any rule fails, nothing is saved.
#
# After joining, a change is an annual raise, a promotion or a correction:
#   - it applies from the 1st of a month, from the latest line's date up
#     to this month (no future months);
#   - a raise or promotion is up to 30% more; a correction is within 30%
#     either way, and is the only way pay goes down;
#   - a promotion moves to a higher title in the same department.
class SalaryChange
  include ActiveModel::Model
  include ActiveModel::Attributes

  # What HR can record after joining. Adjustment is no longer offered; old
  # adjustment lines stay in the history as saved.
  CHANGE_REASONS = %w[annual_raise promotion correction].freeze
  MAX_CHANGE_PERCENT = 30

  attribute :annual_salary, :integer
  attribute :added_on, :date
  attribute :reason, :string
  attribute :note, :string

  # recorded_by: the user saving the change, for the audit trail.
  attr_accessor :employee, :job_title, :recorded_by
  attr_reader :line
  attr_writer :today

  def today = @today || Date.current

  # The months a change can apply from (their 1st days), newest first.
  def self.months_for(employee, today: Date.current)
    latest = employee.current_salary&.added_on or return []
    first = latest.day == 1 ? latest : latest.next_month.beginning_of_month
    (first..today.beginning_of_month).select { |day| day.day == 1 }.reverse
  end

  # The pay a change can be: [lowest, highest], from the current pay.
  def self.pay_range(current_pay, reason)
    highest = current_pay * (100 + MAX_CHANGE_PERCENT) / 100
    lowest = reason == "correction" ? (current_pay * (100 - MAX_CHANGE_PERCENT) + 99) / 100 : current_pay + 1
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

  def current = @current ||= CurrentSalary.find_by(employee_id: employee.id)
  def new_job_title = job_title || current&.job_title

  def follows_the_rules
    if employee.exit_recorded? && reason != "correction"
      errors.add(:base, "#{employee.full_name} is on notice or has left; only a correction can be recorded")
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
    errors.add(:added_on, "must be the 1st of a month") unless added_on.day == 1
    errors.add(:added_on, "can't be in a future month") if added_on > today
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
    lowest, highest = self.class.pay_range(current.annual_salary, reason)
    return if annual_salary.to_i.between?(lowest, highest)

    errors.add(:annual_salary, reason == "correction" ?
      "must be within #{MAX_CHANGE_PERCENT}% of the current salary: #{money(lowest)} to #{money(highest)}" :
      "can be at most #{MAX_CHANGE_PERCENT}% more than the current salary: up to #{money(highest)}")
  end

  def money(amount) = "#{current.currency} #{ActiveSupport::NumberHelper.number_to_delimited(amount)}"

  def must_differ_in_something
    return unless annual_salary == current.annual_salary && new_job_title == current.job_title

    errors.add(:base, "A correction must change the salary or the job title")
  end
end
