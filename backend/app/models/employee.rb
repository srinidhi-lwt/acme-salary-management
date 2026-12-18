class Employee < ApplicationRecord
  CODE_FORMAT = "ACM-%05d".freeze
  EMPLOYMENT_TYPES = %w[full_time contractor].freeze

  belongs_to :country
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
  validate :exit_not_before_joining

  scope :active, -> { where(exited_on: nil) }
  scope :exited, -> { where.not(exited_on: nil) }

  # The employee code (ACM-00042) is derived from the id. SQLite's AUTOINCREMENT
  # never reuses ids, so a code is never given to two people.
  def self.id_from_code(code)
    code.to_s.strip.upcase[/\AACM-(\d+)\z/, 1]&.to_i
  end

  def code = id && format(CODE_FORMAT, id)
  def currency = country&.currency
  def exited? = exited_on.present?
  def job_title = current_salary&.job_title
  def department = job_title&.department

  private

  def exit_not_before_joining
    return unless exited_on && joined_on && exited_on < joined_on

    errors.add(:exited_on, "can't be before the joining date")
  end
end
