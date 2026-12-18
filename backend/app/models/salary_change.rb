# Records a change to someone's pay: closes their current salary history
# line and adds the new one, in one step. If any rule fails, nothing is saved.
class SalaryChange
  include ActiveModel::Model
  include ActiveModel::Attributes

  attribute :annual_salary, :integer
  attribute :added_on, :date
  attribute :reason, :string
  attribute :note, :string

  # recorded_by: the user saving the change, for the audit trail.
  attr_accessor :employee, :job_title, :recorded_by
  attr_reader :line

  validates :employee, :added_on, :recorded_by, presence: true
  validates :reason, inclusion: { in: SalaryHistory::REASONS }
  validates :annual_salary, numericality: { only_integer: true, greater_than: 0 }
  validates :note, presence: { message: "is needed for an adjustment or a correction" },
                   if: -> { reason.in?(SalaryHistory::REASONS_NEEDING_NOTE) }
  validate :follows_the_rules, if: -> { employee && added_on && reason.in?(SalaryHistory::REASONS) }

  def save
    return false unless valid?

    employee.with_lock do
      current&.close!(on: added_on, by: recorded_by)
      @line = employee.salary_histories.create!(
        country: employee.country,
        currency: employee.country.currency,
        job_title: new_job_title,
        annual_salary:, added_on:, reason:, note: note.presence, recorded_by:,
        is_current: true
      )
    end
    true
  end

  private

  def current = @current ||= employee.salary_histories.current.first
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
    errors.add(:added_on, "can't be before the current salary's date") if added_on < current.added_on

    case reason
    when "promotion"
      errors.add(:job_title, "must be more senior for a promotion") unless job_title&.senior_to?(current.job_title)
      must_increase
    when "annual_raise", "adjustment"
      errors.add(:job_title, "can only change with a promotion or a correction") if job_title && job_title != current.job_title
      reason == "annual_raise" ? must_increase : must_differ
    when "correction"
      must_differ_in_something
    end
  end

  def must_increase
    errors.add(:annual_salary, "must be more than the current salary") if annual_salary.to_i <= current.annual_salary
  end

  def must_differ
    errors.add(:annual_salary, "must differ from the current salary") if annual_salary == current.annual_salary
  end

  def must_differ_in_something
    return unless annual_salary == current.annual_salary && new_job_title == current.job_title

    errors.add(:base, "A correction must change the salary or the job title")
  end
end
