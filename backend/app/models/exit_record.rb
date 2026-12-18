# Records that someone is leaving: their last working day, who recorded it,
# when, and a note saying why (required). HR records it while the person serves their
# notice, so the last working day is usually ahead:
#   - normally today up to NOTICE_DAYS ahead;
#   - when they were let go or their contract ended ("immediate"), it may
#     also be up to BACKDATE_DAYS back, for an exit recorded a little late.
class ExitRecord
  include ActiveModel::Model
  include ActiveModel::Attributes

  NOTICE_DAYS = 60
  BACKDATE_DAYS = 10

  attribute :last_working_day, :date
  attribute :immediate, :boolean, default: false
  attribute :note, :string

  attr_accessor :employee, :recorded_by
  attr_writer :today

  validates :employee, :recorded_by, :last_working_day, presence: true
  validates :note, presence: { message: "is needed: say why they are leaving" }, length: { maximum: 500 }
  validate :follows_the_rules, if: -> { employee && last_working_day }

  def today = @today || Date.current
  def earliest = immediate ? today - BACKDATE_DAYS : today
  def latest = today + NOTICE_DAYS

  def save
    return false unless valid?

    employee.with_lock do
      # Checked again under the lock: two HR people may record it at once.
      return false if already_recorded

      employee.update!(exited_on: last_working_day, exit_recorded_by: recorded_by,
                       exit_recorded_on: today, exit_note: note.presence)
    end
    true
  end

  private

  def follows_the_rules
    return if already_recorded

    unless last_working_day.between?(earliest, latest)
      errors.add(:last_working_day, "must be between #{format_day(earliest)} and #{format_day(latest)}")
    end
    if last_working_day < employee.joined_on
      errors.add(:last_working_day, "can't be before the joining date")
    elsif (last_change = employee.salary_histories.maximum(:added_on)) && last_working_day < last_change
      errors.add(:last_working_day, "can't be before the latest pay change, on #{format_day(last_change)}")
    end
  end

  def already_recorded
    return false unless employee.exit_recorded?

    errors.add(:base, "An exit is already recorded for #{employee.full_name}")
    true
  end

  def format_day(date) = date.strftime("%-d %b %Y")
end
