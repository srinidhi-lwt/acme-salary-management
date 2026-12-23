# One line in a person's pay history. Lines are only ever added (see
# AppendOnly): a pay change adds a line and no earlier line is touched.
#   - Today's pay is the person's latest line dated on or before today
#     (CurrentSalary); a later line is upcoming until its date.
#   - A line counts as replaced on the next line's date, by whoever
#     recorded that line; nothing is written onto it.
# The database refuses a line dated before the person's latest one.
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

  validates :annual_salary, numericality: { only_integer: true, greater_than: 0 }
  validates :currency, format: { with: /\A[A-Z]{3}\z/ }
  validates :added_on, presence: true
  validates :reason, inclusion: { in: REASONS }
  validates :note, presence: { message: "is needed for an adjustment or a correction" },
                   if: -> { reason.in?(REASONS_NEEDING_NOTE) }

  scope :chronological, -> { order(:added_on, :id) }
end
