require "rails_helper"

RSpec.describe ReferenceData do
  it "loads every country, department and job title with its level" do
    described_class.load!

    expect(Country.pluck(:code)).to match_array(%w[IN US GB DE CA SG])
    expect(Department.count).to eq(8)
    expect(JobTitle.find_by!(title: "Engineering Director")).to have_attributes(level: 5)
    expect(JobTitle.find_by!(title: "Software Engineer").department.name).to eq("Engineering")
  end

  it "never uses the same job title in two departments, so a title always means one job" do
    titles = described_class::JOB_TITLES.values.flatten

    expect(titles).to eq(titles.uniq)
  end

  it "can run twice without creating duplicates" do
    described_class.load!

    expect { described_class.load! }.not_to change { [ Country.count, Department.count, JobTitle.count, User.count, RatingLevel.count ] }
  end

  it "loads the rating scale, 5 to 10 out of 10" do
    described_class.load!

    expect(RatingLevel.by_score.pluck(:score, :label).first).to eq([ 5, "Did not meet expectations" ])
    expect(RatingLevel.by_score.pluck(:score)).to eq((5..10).to_a)
    expect(RatingLevel.pluck(:out_of).uniq).to eq([ 10 ])
  end

  it "loads the three HR people who record pay changes" do
    described_class.load!

    expect(User.order(:id).pluck(:name, :role)).to eq(
      [ [ "Meera Iyer", "HR Manager" ], [ "Daniel Brooks", "HR Executive" ], [ "Sara Lim", "Payroll Officer" ] ]
    )
  end
end
