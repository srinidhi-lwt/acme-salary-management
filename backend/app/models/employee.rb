class Employee < ApplicationRecord
  CODE_FORMAT = "ACM-%05d".freeze
  EMPLOYMENT_TYPES = %w[full_time contractor].freeze
  EMAIL_TAKEN = "is already used by another employee".freeze

  belongs_to :country
  has_many :salary_histories, -> { chronological }, dependent: :restrict_with_exception, inverse_of: :employee
  # Today's salary and job title: the latest salary history line dated on or
  # before today (the current_salaries database view).
  has_one :current_salary, inverse_of: :employee
  # A change recorded ahead of its date: at most one at a time.
  has_one :upcoming_salary, -> { where(added_on: Date.current.tomorrow..).order(:id) },
          class_name: "SalaryHistory", inverse_of: false
  # Exits are append-only events; the current exit is the recorded one that
  # no event cancels (the current_exits database view).
  has_many :exit_events, -> { chronological }, dependent: :restrict_with_exception, inverse_of: :employee
  has_one :current_exit, inverse_of: :employee

  normalizes :email, with: ->(email) { email.strip.downcase }
  normalizes :full_name, with: ->(name) { name.squish }

  validates :full_name, presence: true, length: { maximum: 120 }
  validates :email, presence: true, uniqueness: { message: EMAIL_TAKEN },
                    format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :employment_type, inclusion: { in: EMPLOYMENT_TYPES }
  validates :joined_on, presence: true

  # An exit is recorded while the person serves their notice, so the last
  # working day is often in the future. Up to and including that day they
  # still work here (active, "on notice"); from the next day, they have left.
  scope :with_current_exit, -> { left_joins(:current_exit) }
  scope :active, lambda { |today = Date.current|
    with_current_exit.where("current_exits.last_working_day IS NULL OR current_exits.last_working_day >= ?", today)
  }
  scope :exited, ->(today = Date.current) { with_current_exit.where(current_exits: { last_working_day: ...today }) }
  scope :on_notice, ->(today = Date.current) { with_current_exit.where(current_exits: { last_working_day: today.. }) }

  # The employee code (ACM-00042) is derived from the id. SQLite's AUTOINCREMENT
  # never reuses ids, so a code is never given to two people.
  def self.id_from_code(code)
    code.to_s.strip.upcase[/\AACM-(\d+)\z/, 1]&.to_i
  end

  def code = id && format(CODE_FORMAT, id)
  def currency = country&.currency
  # The last working day of the current exit (none while not leaving).
  def exited_on = current_exit&.last_working_day
  def exit_recorded? = current_exit.present?
  def exited?(today = Date.current) = exit_recorded? && exited_on < today
  def on_notice?(today = Date.current) = exit_recorded? && exited_on >= today
  def status(today = Date.current) = (exited?(today) && "exited") || (on_notice?(today) && "on_notice") || "active"
  def job_title = current_salary&.job_title
  def department = job_title&.department
end
