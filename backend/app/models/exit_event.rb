# One thing that happened to someone's exit, kept for good:
#   - "recorded": HR recorded that the person is leaving, with the last
#     working day;
#   - "cancelled": HR cancelled a recorded exit (e.g. a resignation was
#     withdrawn); the row points to the exit it cancels.
# Rows are only ever added: see AppendOnly.
class ExitEvent < ApplicationRecord
  include AppendOnly

  KINDS = %w[recorded cancelled].freeze

  belongs_to :employee
  belongs_to :recorded_by, class_name: "User"
  belongs_to :cancels, class_name: "ExitEvent", optional: true
  has_one :cancellation, class_name: "ExitEvent", foreign_key: :cancels_id,
                         dependent: :restrict_with_exception, inverse_of: :cancels

  validates :kind, inclusion: { in: KINDS }
  validates :recorded_on, presence: true
  validates :note, length: { maximum: 500 }
  validates :last_working_day, presence: true, if: :recorded?
  validates :cancels, absence: true, if: :recorded?
  validates :cancels, presence: true, if: :cancelled?
  validates :last_working_day, absence: true, if: :cancelled?
  validate :cancels_a_recorded_exit_of_the_same_person, if: -> { cancelled? && cancels }

  scope :chronological, -> { order(:recorded_on, :id) }

  def recorded? = kind == "recorded"
  def cancelled? = kind == "cancelled"

  private

  def cancels_a_recorded_exit_of_the_same_person
    return if cancels.recorded? && cancels.employee_id == employee_id

    errors.add(:cancels, "must be a recorded exit of the same person")
  end
end
