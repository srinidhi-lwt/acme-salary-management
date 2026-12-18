require "rails_helper"

RSpec.describe Employee do
  describe "validations" do
    it "is valid with the factory defaults" do
      expect(build(:employee)).to be_valid
    end

    it "requires a full name" do
      employee = build(:employee, full_name: "  ")

      expect(employee).not_to be_valid
      expect(employee.errors[:full_name]).to include("can't be blank")
    end

    it "rejects an email that is already used, ignoring case and spaces" do
      create(:employee, email: "ananya.rao@acme.example")
      duplicate = build(:employee, email: "  Ananya.Rao@ACME.example ")

      expect(duplicate).not_to be_valid
      expect(duplicate.errors[:email]).to include("has already been taken")
    end

    it "rejects an email without a domain" do
      expect(build(:employee, email: "ananya")).not_to be_valid
    end

    it "requires a country" do
      expect(build(:employee, country: nil)).not_to be_valid
    end

    it "only accepts full-time or contractor" do
      expect(build(:employee, employment_type: "intern")).not_to be_valid
    end

    it "does not allow an exit date before the joining date" do
      employee = build(:employee, joined_on: Date.new(2024, 1, 1), exited_on: Date.new(2023, 12, 31))

      expect(employee).not_to be_valid
      expect(employee.errors[:exited_on]).to include("can't be before the joining date")
    end
  end

  describe "normalization" do
    it "stores email in lower case without surrounding spaces" do
      expect(build(:employee, email: " Ananya.Rao@ACME.example ").email).to eq("ananya.rao@acme.example")
    end

    it "collapses extra spaces in the full name" do
      expect(build(:employee, full_name: "  Ananya   Rao ").full_name).to eq("Ananya Rao")
    end
  end

  describe "#code" do
    it "is ACM- followed by the id padded to five digits" do
      expect(build(:employee, id: 42).code).to eq("ACM-00042")
    end

    it "can be turned back into an id, whatever the case" do
      expect(described_class.id_from_code(" acm-00042 ")).to eq(42)
      expect(described_class.id_from_code("Ananya")).to be_nil
    end
  end

  describe "#currency" do
    it "follows the country" do
      singapore = create(:country, code: "SG", name: "Singapore", currency: "SGD")

      expect(build(:employee).currency).to eq("INR")
      expect(build(:employee, country: singapore).currency).to eq("SGD")
    end
  end

  describe "job title and department" do
    it "come from the current salary line" do
      lead = create(:job_title, title: "Lead Engineer", level: 3)
      employee = create(:employee, :with_salary, job_title: lead)

      expect(employee.job_title).to eq(lead)
      expect(employee.department.name).to eq("Engineering")
    end
  end

  describe "exit audit trail" do
    it "needs who recorded the exit and when, together with the last working day" do
      expect(build(:employee, exited_on: Date.new(2026, 1, 31), exit_recorded_by: nil)).not_to be_valid
      expect(build(:employee, exit_recorded_on: Date.new(2026, 1, 1))).not_to be_valid
      expect(build(:employee, exited_on: Date.new(2026, 1, 31))).to be_valid
    end

    it "is enforced by the database too" do
      employee = build(:employee, exited_on: Date.new(2026, 1, 31), exit_recorded_by: nil)

      expect { employee.save!(validate: false) }.to raise_error(ActiveRecord::StatementInvalid, /exit_recorded_with_exit_date/)
    end
  end

  describe ".active and .exited" do
    let(:today) { Date.new(2026, 12, 18) }

    it "separates people who have left from people who are still here" do
      current = create(:employee)
      former = create(:employee, :exited)

      expect(described_class.active(today)).to contain_exactly(current)
      expect(described_class.exited(today)).to contain_exactly(former)
    end

    it "keeps people serving their notice active until their last working day has passed" do
      on_notice = create(:employee, exited_on: today + 30)
      last_day_today = create(:employee, exited_on: today)

      expect(described_class.active(today)).to contain_exactly(on_notice)
      expect(described_class.exited(today)).to contain_exactly(last_day_today)
    end
  end

  describe "#status" do
    let(:today) { Date.new(2026, 12, 18) }

    it "is active, on notice (last day ahead) or exited (last day today or earlier)" do
      expect(build(:employee).status(today)).to eq("active")
      expect(build(:employee, exited_on: today + 1).status(today)).to eq("on_notice")
      expect(build(:employee, exited_on: today).status(today)).to eq("exited")
    end
  end
end
