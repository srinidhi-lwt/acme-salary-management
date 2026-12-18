# Cancels someone's current exit, e.g. when a resignation is withdrawn. It
# adds a "cancelled" exit event pointing to the exit: nothing is changed or
# deleted, so the cancelled exit stays in the record.
#
# Allowed only while the person is on notice: up to and including their
# last working day. Once they have left, the exit stands.
class ExitCancellation
  include ActiveModel::Model
  include ActiveModel::Attributes

  attribute :note, :string

  attr_accessor :employee, :recorded_by
  attr_writer :today

  validates :employee, :recorded_by, presence: true
  validates :note, length: { maximum: 500 }
  validate :can_be_cancelled, if: -> { employee }

  def today = @today || Date.current

  def save
    return false unless valid?

    employee.with_lock do
      # Checked again under the lock: someone may have cancelled it meanwhile.
      return false unless can_be_cancelled

      employee.exit_events.create!(kind: "cancelled", cancels_id: employee.current_exit.exit_event_id,
                                   note: note.presence, recorded_by:, recorded_on: today)
    end
    employee.reload # so it shows that there is no current exit any more
    true
  end

  private

  def can_be_cancelled
    exit = employee.current_exit
    if exit.nil?
      errors.add(:base, "There is no exit to cancel for #{employee.full_name}")
    elsif exit.last_working_day < today
      errors.add(:base, "#{employee.full_name} has already left (last working day " \
                        "#{exit.last_working_day.strftime('%-d %b %Y')}); an exit can only be cancelled up to that day")
    end
    errors.empty?
  end
end
