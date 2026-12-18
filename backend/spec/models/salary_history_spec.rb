require "rails_helper"

RSpec.describe SalaryHistory do
  it "is valid with the factory defaults" do
    expect(build(:salary_history)).to be_valid
  end

  it "needs a whole, positive yearly salary" do
    expect(build(:salary_history, annual_salary: 0)).not_to be_valid
    expect(build(:salary_history, annual_salary: 1500.5)).not_to be_valid
  end

  it "only accepts the five reasons" do
    expect(build(:salary_history, reason: "bonus")).not_to be_valid
  end

  it "needs a note for an adjustment or a correction" do
    line = build(:salary_history, reason: "adjustment", note: "")

    expect(line).not_to be_valid
    expect(line.errors[:note]).to include("is needed for an adjustment or a correction")
    expect(build(:salary_history, reason: "correction", note: "A zero was missing")).to be_valid
  end

  it "has no edited-on date while current, and needs one once replaced" do
    expect(build(:salary_history, is_current: true, edited_on: Date.new(2024, 1, 1))).not_to be_valid
    expect(build(:salary_history, is_current: false, edited_on: nil)).not_to be_valid
  end

  describe "write-once lines" do
    let(:line) { create(:salary_history) }

    it "refuses to change the amount after saving" do
      expect { line.update(annual_salary: 9_999_999) }.to raise_error(ActiveRecord::ReadonlyAttributeError)
    end

    it "can only be closed: is current becomes false, edited on and edited by are set" do
      sara = create(:user, name: "Sara Lim", email: "sara.lim@acme.example", role: "Payroll Officer")
      line.close!(on: Date.new(2025, 4, 1), by: sara)

      expect(line.reload).to have_attributes(is_current: false, edited_on: Date.new(2025, 4, 1),
                                             edited_by: sara, annual_salary: 1_200_000)
    end

    it "never changes who recorded it" do
      sara = create(:user, name: "Sara Lim", email: "sara.lim@acme.example", role: "Payroll Officer")

      expect { line.update(recorded_by: sara) }.to raise_error(ActiveRecord::ReadonlyAttributeError)
    end

    it "cannot be deleted" do
      expect(line.destroy).to be(false)
      expect(described_class.exists?(line.id)).to be(true)
    end
  end

  describe "audit trail" do
    it "needs who recorded the line" do
      expect(build(:salary_history, recorded_by: nil)).not_to be_valid
    end

    it "has edited by exactly when it has edited on" do
      expect(build(:salary_history, is_current: false, edited_on: Date.new(2025, 4, 1), edited_by: nil)).not_to be_valid
      expect(build(:salary_history, is_current: true, edited_by: create(:user))).not_to be_valid
    end
  end

  describe "database guarantees" do
    it "refuses a second current line for the same person" do
      first = create(:salary_history)

      expect {
        create(:salary_history, employee: first.employee, job_title: first.job_title)
      }.to raise_error(ActiveRecord::RecordNotUnique)
    end

    it "refuses a replaced line without edited by, even if model checks are skipped" do
      line = build(:salary_history, is_current: false, edited_on: Date.new(2025, 4, 1), edited_by: nil)

      expect { line.save!(validate: false) }.to raise_error(ActiveRecord::StatementInvalid, /edited_by_matches_edited_on/)
    end

    it "refuses a salary of zero even if model checks are skipped" do
      line = build(:salary_history, annual_salary: 0)

      expect { line.save!(validate: false) }.to raise_error(ActiveRecord::StatementInvalid, /annual_salary_positive/)
    end
  end
end
