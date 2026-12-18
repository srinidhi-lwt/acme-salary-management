require "rails_helper"

RSpec.describe JobTitle do
  let(:engineering) { create(:department, name: "Engineering") }
  let(:sales) { create(:department, name: "Sales") }

  it "does not allow the same title twice, even in another department" do
    create(:job_title, title: "Lead Engineer", department: engineering, level: 3)
    duplicate = described_class.new(title: "Lead Engineer", department: sales, level: 1)

    expect(duplicate).not_to be_valid
  end

  it "does not allow two titles at the same level in one department" do
    create(:job_title, title: "Software Engineer", department: engineering, level: 1)
    clash = described_class.new(title: "Junior Engineer", department: engineering, level: 1)

    expect(clash).not_to be_valid
  end

  describe "#senior_to?" do
    let(:engineer) { create(:job_title, title: "Software Engineer", department: engineering, level: 1) }
    let(:lead) { create(:job_title, title: "Lead Engineer", department: engineering, level: 3) }
    let(:sales_exec) { create(:job_title, title: "Sales Executive", department: sales, level: 1) }

    it "is true for a higher level in the same department" do
      expect(lead.senior_to?(engineer)).to be(true)
      expect(engineer.senior_to?(lead)).to be(false)
    end

    it "compares levels even across departments" do
      expect(lead.senior_to?(sales_exec)).to be(true)
      expect(sales_exec.senior_to?(lead)).to be(false)
    end
  end
end
