# One line in a person's pay history. Lines are written once: the amount,
# title, country, currency, date, reason and note never change. Replacing a
# line only closes it (is_current becomes false and edited_on is set).
class SalaryHistory < ApplicationRecord
  REASONS = %w[joining annual_raise promotion adjustment correction].freeze
  REASONS_NEEDING_NOTE = %w[adjustment correction].freeze

  belongs_to :employee
  belongs_to :country
  belongs_to :job_title

  attr_readonly :employee_id, :country_id, :job_title_id, :annual_salary, :currency,
                :added_on, :reason, :note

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

  def close!(on:)
    update!(is_current: false, edited_on: on)
  end

  private

  def edited_on_matches_is_current
    if is_current? && edited_on.present?
      errors.add(:edited_on, "must be empty on the current line")
    elsif !is_current? && edited_on.blank?
      errors.add(:edited_on, "is needed once a line has been replaced")
    end
  end
end
