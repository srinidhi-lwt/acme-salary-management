require "rails_helper"

RSpec.describe Catalog do
  it "never uses the same job title in two departments, so a title always means one job" do
    titles = described_class::JOB_TITLES.values.flatten

    expect(titles).to eq(titles.uniq)
  end

  it "gives every country a currency" do
    expect(described_class::COUNTRIES.values.map(&:currency)).to all(match(/\A[A-Z]{3}\z/))
  end

  it "lists the most senior title last in each department" do
    expect(described_class.job_titles_for("Engineering").last).to eq("Engineering Director")
    expect(described_class.job_titles_for("Sales").last).to eq("Sales Head")
  end
end
