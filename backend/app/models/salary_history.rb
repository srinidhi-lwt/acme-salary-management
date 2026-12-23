# One line in a person's pay history. Lines are only ever added (see
# AppendOnly): a pay change adds a line and no earlier line is touched.
#   - Today's pay is the person's latest line dated on or before today
#     (CurrentSalary); a later line is upcoming until its date.
#   - A line counts as replaced on the next line's date, by whoever
#     recorded that line; nothing is written onto it.
# The database refuses a line dated before the person's latest one.
#
# A joining line or a year-end line (one that notes its review cycle) can
# also carry a one-time cash bonus, in the line's currency. It is never
# added to the yearly salary. Amounts are exact, to 2 decimals at most.
class SalaryHistory < ApplicationRecord
  include AppendOnly

  REASONS = %w[joining annual_raise promotion adjustment correction].freeze
  REASONS_NEEDING_NOTE = %w[adjustment correction].freeze

  belongs_to :employee
  belongs_to :country
  belongs_to :job_title
  belongs_to :recorded_by, class_name: "User"
  # The review cycle whose raise round added this line; empty otherwise.
  belongs_to :review_cycle, optional: true

  validates :annual_salary, numericality: { greater_than: 0 }
  validates :currency, format: { with: /\A[A-Z]{3}\z/ }
  validates :added_on, presence: true
  validates :reason, inclusion: { in: REASONS }
  validates :note, presence: { message: "is needed for an adjustment or a correction" },
                   if: -> { reason.in?(REASONS_NEEDING_NOTE) }

  validates :bonus_amount, numericality: { greater_than: 0 }, allow_nil: true
  validate :at_most_two_decimals
  validate :bonus_only_on_joining_or_year_end

  scope :chronological, -> { order(:added_on, :id) }

  # Amounts as JSON numbers (a decimal would go out as a string).
  def self.money(amount) = amount&.to_f

  private

  # Pay is kept exactly, never rounded to a whole unit, but to 2 decimals
  # at most. Checked on the value as given: the column would round it.
  def at_most_two_decimals
    %i[annual_salary bonus_amount].each do |field|
      given = BigDecimal(read_attribute_before_type_cast(field).to_s, exception: false)
      errors.add(field, "can have at most 2 decimals") if given && (given * 100) % 1 != 0
    end
  end

  def bonus_only_on_joining_or_year_end
    return if reason == "joining" || review_cycle_id.present?

    errors.add(:bonus_amount, "can only be on a joining line or a year-end line") if bonus_amount
  end
end
