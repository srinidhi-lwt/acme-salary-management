require "rails_helper"

RSpec.describe EmployeeDetailsEdit do
  let(:today) { Date.new(2026, 12, 18) }
  let(:employee) { create(:employee, full_name: "Ben Harris", email: "ben.harris@acme.example") }

  def edit(full_name: "Ben Harris", email: "ben.harris@acme.example")
    described_class.new(employee:, full_name:, email:).tap { |e| e.today = today }
  end

  it "changes the full name and email, tidied, on the employee row" do
    expect(edit(full_name: "  Benjamin   Harris ", email: " Ben.H@ACME.example ").save).to be(true)

    expect(employee.reload).to have_attributes(full_name: "Benjamin Harris", email: "ben.h@acme.example")
  end

  it "needs a full name of up to 120 characters" do
    expect(edit(full_name: "  ").tap(&:save).errors[:full_name]).to include("can't be blank")
    expect(edit(full_name: "x" * 121).tap(&:save).errors[:full_name].first).to match(/too long/)
    expect(employee.reload.full_name).to eq("Ben Harris")
  end

  it "needs a valid email that nobody else uses, ignoring capitals" do
    create(:employee, email: "aarav.agarwal@acme.example")

    expect(edit(email: "ben").tap(&:save).errors[:email]).to include("is invalid")
    expect(edit(email: "Aarav.Agarwal@acme.example").tap(&:save).errors[:email]).to include("is already used by another employee")
    expect(employee.reload.email).to eq("ben.harris@acme.example")
  end

  it "treats a missing value as empty" do
    expect(edit(email: nil).tap(&:save).errors[:email]).to include("can't be blank")
  end

  it "is allowed while the person is on notice" do
    create(:exit_event, employee:, last_working_day: today, recorded_on: today - 30)

    expect(edit(full_name: "Benjamin Harris").save).to be(true)
  end

  it "is refused once the person has left" do
    create(:exit_event, employee:, last_working_day: today - 1, recorded_on: today - 30)

    change = edit(full_name: "Benjamin Harris")
    expect(change.save).to be(false)
    expect(change.errors[:base]).to include("Ben Harris has left, so their details can't be changed")
    expect(employee.reload.full_name).to eq("Ben Harris")
  end
end
