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

    it "only accepts departments from the fixed list" do
      expect(build(:employee, department: "Space")).not_to be_valid
    end

    it "only accepts a job title that belongs to the department" do
      employee = build(:employee, department: "Sales", job_title: "Software Engineer")

      expect(employee).not_to be_valid
      expect(employee.errors[:job_title]).to include("is not a job title in Sales")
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

  describe ".active and .exited" do
    it "separates people who have left from people who are still here" do
      current = create(:employee)
      former = create(:employee, :exited)

      expect(described_class.active).to contain_exactly(current)
      expect(described_class.exited).to contain_exactly(former)
    end
  end
end
