# One thing that happened to someone's exit, kept for good:
#   - "recorded": HR recorded that the person is leaving, with the last
#     working day;
#   - "cancelled": HR cancelled a recorded exit (e.g. a resignation was
#     withdrawn); the row points to the exit it cancels.
# Rows are only ever added. Rails treats saved rows as read-only, and the
# database refuses any update or delete (see GUARD_SQL).
class ExitEvent < ApplicationRecord
  KINDS = %w[recorded cancelled].freeze

  # The database's append-only guard. The migration creates it; the sample
  # data reset (lib/sample_data.rb) lifts it only to wipe and reseed.
  GUARD_SQL = [
    "CREATE TRIGGER exit_events_never_updated BEFORE UPDATE ON exit_events " \
    "BEGIN SELECT RAISE(ABORT, 'exit events are only ever added: they cannot be changed'); END",
    "CREATE TRIGGER exit_events_never_deleted BEFORE DELETE ON exit_events " \
    "BEGIN SELECT RAISE(ABORT, 'exit events are only ever added: they cannot be deleted'); END"
  ].freeze
  GUARD_TRIGGERS = %w[exit_events_never_updated exit_events_never_deleted].freeze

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

  def self.without_guard
    GUARD_TRIGGERS.each { |name| connection.execute("DROP TRIGGER IF EXISTS #{name}") }
    yield
  ensure
    GUARD_SQL.each { |sql| connection.execute(sql) }
  end

  def recorded? = kind == "recorded"
  def cancelled? = kind == "cancelled"

  # Saved rows are never changed or destroyed.
  def readonly? = persisted? || super

  private

  def cancels_a_recorded_exit_of_the_same_person
    return if cancels.recorded? && cancels.employee_id == employee_id

    errors.add(:cancels, "must be a recorded exit of the same person")
  end
end
