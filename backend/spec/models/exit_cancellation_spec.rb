require "rails_helper"

RSpec.describe ExitCancellation do
  let(:today) { Date.new(2026, 12, 18) }
  let(:meera) { create(:user) }
  let(:sara) { create(:user, name: "Sara Lim", email: "sara.lim@acme.example", role: "Payroll Officer") }
  let(:employee) { create(:employee, :with_salary, full_name: "Ben Harris") }

  def record_exit(last_day)
    create(:exit_event, employee:, last_working_day: last_day, recorded_by: meera, recorded_on: today - 5)
  end

  def cancel(note: "Resignation withdrawn")
    described_class.new(employee:, recorded_by: sara, note:).tap { |c| c.today = today }
  end

  it "adds a cancelled event pointing to the exit, and the person is no longer leaving" do
    exit = record_exit(today + 30)

    expect(cancel.save).to be(true)
    expect(employee.exit_events.last).to have_attributes(kind: "cancelled", cancels: exit, recorded_by: sara,
                                                         recorded_on: today, note: "Resignation withdrawn")
    expect(employee.current_exit).to be_nil
    expect(employee.status(today)).to eq("active")
  end

  it "keeps the cancelled exit in the record, unchanged" do
    exit = record_exit(today + 30)
    cancel.save

    expect(employee.exit_events.map(&:kind)).to eq(%w[recorded cancelled])
    expect(exit.reload).to have_attributes(last_working_day: today + 30, recorded_by: meera)
  end

  it "is allowed on the last working day itself" do
    record_exit(today)

    expect(cancel.save).to be(true)
  end

  it "is refused once the person has left" do
    record_exit(today - 1)

    cancellation = cancel
    expect(cancellation.save).to be(false)
    expect(cancellation.errors[:base].first).to match(/has already left \(last working day 17 Dec 2026\)/)
    expect(employee.exit_events.count).to eq(1)
  end

  it "is refused when there is no exit to cancel" do
    cancellation = cancel

    expect(cancellation.save).to be(false)
    expect(cancellation.errors[:base]).to include("There is no exit to cancel for Ben Harris")
  end

  it "lets a new exit be recorded after a cancellation" do
    record_exit(today + 30)
    cancel.save

    again = ExitRecord.new(employee:, recorded_by: meera, last_working_day: today + 45).tap { |r| r.today = today }
    expect(again.save).to be(true)
    expect(employee.exit_events.map(&:kind)).to eq(%w[recorded cancelled recorded])
    expect(employee.exited_on).to eq(today + 45)
  end

  it "has an optional note" do
    record_exit(today + 30)

    expect(cancel(note: "").save).to be(true)
    expect(employee.exit_events.last.note).to be_nil
  end
end
