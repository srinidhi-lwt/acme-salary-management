require "rails_helper"

RSpec.describe ExitRecord do
  let(:today) { Date.new(2026, 12, 18) }
  let(:hr) { create(:user) }
  let(:employee) { create(:employee, :with_salary, joined_on: Date.new(2022, 4, 1)) }

  def record(note: "Resigned", **attributes)
    described_class.new(employee:, recorded_by: hr, note:, **attributes).tap { |r| r.today = today }
  end

  def day_errors(**attributes)
    record(**attributes).tap(&:validate).errors[:last_working_day]
  end

  it "saves the last working day with who recorded it, today's date and the note" do
    exit = record(last_working_day: Date.new(2027, 2, 16), note: "Moving abroad")

    expect(exit.save).to be(true)
    expect(employee.exit_events.sole).to have_attributes(kind: "recorded", last_working_day: Date.new(2027, 2, 16),
                                                         let_go: false, recorded_by: hr, recorded_on: today,
                                                         note: "Moving abroad")
    expect(employee.reload.exited_on).to eq(Date.new(2027, 2, 16))
  end

  it "allows today up to 60 days ahead, the notice period" do
    expect(record(last_working_day: today)).to be_valid
    expect(record(last_working_day: today + 60)).to be_valid
    expect(day_errors(last_working_day: today + 61)).to include("must be between 18 Dec 2026 and 16 Feb 2027")
    expect(record(last_working_day: today - 1)).not_to be_valid
  end

  it "allows only 1 week back or ahead when they were let go or their contract ended" do
    expect(record(last_working_day: today - 7, immediate: true)).to be_valid
    expect(record(last_working_day: today + 7, immediate: true)).to be_valid
    expect(day_errors(last_working_day: today - 8, immediate: true)).to include("must be between 11 Dec 2026 and 25 Dec 2026")
    expect(day_errors(last_working_day: today + 8, immediate: true)).to include("must be between 11 Dec 2026 and 25 Dec 2026")
  end

  it "can't be before the latest pay change" do
    create(:employee, :with_salary) # someone else's pay doesn't count
    raise_pay = SalaryChange.new(employee:, recorded_by: hr, reason: "annual_raise", annual_salary: 1_300_000,
                                 added_on: today - 2)
    expect(raise_pay.save).to be(true)

    expect(day_errors(last_working_day: today - 5, immediate: true))
      .to include("can't be before the latest pay change, on 16 Dec 2026")
  end

  it "needs a last working day and who is recording it" do
    expect(record(last_working_day: nil)).not_to be_valid
    expect(described_class.new(employee:, last_working_day: today, note: "Resigned")).not_to be_valid
  end

  it "saves without a note: the reason belongs in the HR system" do
    expect(record(last_working_day: today + 30, note: "  ").save).to be(true)
    expect(employee.exit_events.sole.note).to be_nil
  end

  it "is refused when an exit is already recorded, and changes nothing" do
    record(last_working_day: today + 30).save

    second = record(last_working_day: today + 10)
    expect(second.save).to be(false)
    expect(second.errors[:base]).to include(/already recorded/)
    expect(employee.reload.exited_on).to eq(today + 30)
  end

  it "never touches the pay history" do
    expect { record(last_working_day: today + 30).save }.not_to(change { employee.salary_histories.reload.map(&:attributes) })
  end
end
