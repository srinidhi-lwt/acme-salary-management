# One line in a person's pay history. Lines are written once: the amount,
# title, country, currency, date, reason, note and who recorded it never
# change. Replacing a line only closes it (is_current becomes false, and
# edited_on and edited_by are set).
class SalaryHistory < ApplicationRecord
  REASONS = %w[joining annual_raise promotion adjustment correction].freeze
  REASONS_NEEDING_NOTE = %w[adjustment correction].freeze

  belongs_to :employee
  belongs_to :country
  belongs_to :job_title
  belongs_to :recorded_by, class_name: "User"
  belongs_to :edited_by, class_name: "User", optional: true

  attr_readonly :employee_id, :country_id, :job_title_id, :annual_salary, :currency,
                :added_on, :reason, :note, :recorded_by_id

  validates :annual_salary, numericality: { only_integer: true, greater_than: 0 }
  validates :currency, format: { with: /\A[A-Z]{3}\z/ }
  validates :added_on, presence: true
  validates :reason, inclusion: { in: REASONS }
  validates :note, presence: { message: "is needed for an adjustment or a correction" },
                   if: -> { reason.in?(REASONS_NEEDING_NOTE) }
  validate :edited_on_matches_is_current

  before_destroy { throw :abort }

  scope :current, -> { where(is_current: true) }
  scope :chronological, -> { order(:added_on, :id) }

  def close!(on:, by:)
    update!(is_current: false, edited_on: on, edited_by: by)
  end

  private

  def edited_on_matches_is_current
    if is_current? && edited_on.present?
      errors.add(:edited_on, "must be empty on the current line")
    elsif !is_current? && edited_on.blank?
      errors.add(:edited_on, "is needed once a line has been replaced")
    end
    errors.add(:edited_by, "must be set exactly when edited on is") if edited_on.present? != edited_by_id.present?
  end
end
