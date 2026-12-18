class Employee < ApplicationRecord
  CODE_FORMAT = "ACM-%05d".freeze

  belongs_to :country
  has_many :salary_histories, -> { chronological }, dependent: :restrict_with_exception, inverse_of: :employee

  normalizes :email, with: ->(email) { email.strip.downcase }
  normalizes :full_name, with: ->(name) { name.squish }

  validates :full_name, presence: true, length: { maximum: 120 }
  validates :email, presence: true, uniqueness: true,
                    format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :department, inclusion: { in: Catalog::DEPARTMENTS }
  validates :employment_type, inclusion: { in: Catalog::EMPLOYMENT_TYPES }
  validates :joined_on, presence: true
  validate :job_title_belongs_to_department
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

  private

  def job_title_belongs_to_department
    return if Catalog.job_titles_for(department).include?(job_title)

    errors.add(:job_title, "is not a job title in #{department.presence || 'this department'}")
  end

  def exit_not_before_joining
    return unless exited_on && joined_on && exited_on < joined_on

    errors.add(:exited_on, "can't be before the joining date")
  end
end
