# Read-only: each person's current exit, from the current_exits database
# view (their recorded exit that no cancellation points to).
class CurrentExit < ApplicationRecord
  self.primary_key = :exit_event_id

  belongs_to :employee
  belongs_to :recorded_by, class_name: "User"
  belongs_to :exit_event

  def readonly? = true
end
