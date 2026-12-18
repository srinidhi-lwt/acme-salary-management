class Employee < ApplicationRecord
  CODE_FORMAT = "ACM-%05d".freeze
  EMPLOYMENT_TYPES = %w[full_time contractor].freeze

  belongs_to :country
  # The audit trail for an exit: who recorded it, and on which day.
  belongs_to :exit_recorded_by, class_name: "User", optional: true
  has_many :salary_histories, -> { chronological }, dependent: :restrict_with_exception, inverse_of: :employee
  # Today's salary and job title: the salary history line marked current.
  has_one :current_salary, -> { where(is_current: true) }, class_name: "SalaryHistory", inverse_of: :employee

  normalizes :email, with: ->(email) { email.strip.downcase }
  normalizes :full_name, with: ->(name) { name.squish }

  validates :full_name, presence: true, length: { maximum: 120 }
  validates :email, presence: true, uniqueness: true,
                    format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :employment_type, inclusion: { in: EMPLOYMENT_TYPES }
  validates :joined_on, presence: true
  validates :exit_note, length: { maximum: 500 }
  validate :exit_not_before_joining
  validate :exit_recorded_with_exit_date

  # An exit is recorded while the person serves their notice, so the last
  # working day is often in the future. Until that day has passed they are
  # still active (and "on notice"); after it, they have left.
  scope :active, ->(today = Date.current) { where(exited_on: nil).or(where(exited_on: (today + 1)..)) }
  scope :exited, ->(today = Date.current) { where(exited_on: ..today) }
  scope :on_notice, ->(today = Date.current) { where(exited_on: (today + 1)..) }

  # The employee code (ACM-00042) is derived from the id. SQLite's AUTOINCREMENT
  # never reuses ids, so a code is never given to two people.
  def self.id_from_code(code)
    code.to_s.strip.upcase[/\AACM-(\d+)\z/, 1]&.to_i
  end

  def code = id && format(CODE_FORMAT, id)
  def currency = country&.currency
  def exit_recorded? = exited_on.present?
  def exited?(today = Date.current) = exit_recorded? && exited_on <= today
  def on_notice?(today = Date.current) = exit_recorded? && exited_on > today
  def status(today = Date.current) = (exited?(today) && "exited") || (on_notice?(today) && "on_notice") || "active"
  def job_title = current_salary&.job_title
  def department = job_title&.department

  private

  def exit_not_before_joining
    return unless exited_on && joined_on && exited_on < joined_on

    errors.add(:exited_on, "can't be before the joining date")
  end

  def exit_recorded_with_exit_date
    return if [ exited_on, exit_recorded_by, exit_recorded_on ].map(&:present?).uniq.size == 1

    errors.add(:base, "An exit needs its last working day, who recorded it and when, all together")
  end
end
