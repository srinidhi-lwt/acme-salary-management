class Employee < ApplicationRecord
  CODE_FORMAT = "ACM-%05d".freeze
  EMPLOYMENT_TYPES = %w[full_time contractor].freeze
  EMAIL_TAKEN = "is already used by another employee".freeze

  belongs_to :country
  has_many :salary_histories, -> { chronological }, dependent: :restrict_with_exception, inverse_of: :employee
  # Today's salary and job title: the latest salary history line dated on or
  # before today (the current_salaries database view).
  has_many :performance_reviews, dependent: :restrict_with_exception
  has_one :current_salary, inverse_of: :employee
  # A change recorded ahead of its date: at most one at a time.
  has_one :upcoming_salary, -> { where(added_on: Date.current.tomorrow..).order(:id) },
          class_name: "SalaryHistory", inverse_of: false

  normalizes :email, with: ->(email) { email.strip.downcase }
  normalizes :full_name, with: ->(name) { name.squish }

  validates :full_name, presence: true, length: { maximum: 120 }
  validates :email, presence: true, uniqueness: { message: EMAIL_TAKEN },
                    format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :employment_type, inclusion: { in: EMPLOYMENT_TYPES }
  validates :joined_on, presence: true

  # The last working day comes from ACME's Joining and Leaving system; this
  # app only reads it. It is set while the person serves their notice, so it
  # is often in the future: up to and including that day they still work
  # here (active, "on notice"); from the next day, they have left.
  scope :active, ->(today = Date.current) { where("employees.last_working_day IS NULL OR employees.last_working_day >= ?", today) }
  scope :exited, ->(today = Date.current) { where(last_working_day: ...today) }
  scope :on_notice, ->(today = Date.current) { where(last_working_day: today..) }

  # The employee code (ACM-00042) is derived from the id. SQLite's AUTOINCREMENT
  # never reuses ids, so a code is never given to two people.
  def self.id_from_code(code)
    code.to_s.strip.upcase[/\AACM-(\d+)\z/, 1]&.to_i
  end

  def code = id && format(CODE_FORMAT, id)
  def currency = country&.currency
  # Sent to the screens as exited_on.
  def exited_on = last_working_day
  # On notice or already left: a last working day is known.
  def leaving? = last_working_day.present?
  def exited?(today = Date.current) = leaving? && last_working_day < today
  def on_notice?(today = Date.current) = leaving? && last_working_day >= today
  def status(today = Date.current) = (exited?(today) && "exited") || (on_notice?(today) && "on_notice") || "active"
  def job_title = current_salary&.job_title
  def department = job_title&.department
end
