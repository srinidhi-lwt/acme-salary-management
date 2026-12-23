require "rails_helper"

RSpec.describe PerformanceReview do
  let(:employee) { create(:employee) }
  let(:cycle) { create(:review_cycle) }

  it "is one per person per cycle" do
    create(:performance_review, employee:, review_cycle: cycle)

    again = build(:performance_review, employee:, review_cycle: cycle)
    expect(again).not_to be_valid
    expect(again.errors[:employee_id]).to include("already has a review in this cycle")
  end

  it "promotes only people rated 8 or more" do
    seven = create(:rating_level, score: 7, label: "Met some expectations")
    eight = create(:rating_level, score: 8, label: "Met all expectations")

    expect(build(:performance_review, employee:, review_cycle: cycle, rating_level: eight, promoted: true)).to be_valid
    expect(build(:performance_review, employee:, review_cycle: cycle, rating_level: seven, promoted: true)
      .tap(&:valid?).errors[:promoted]).to include("needs a rating of 8 or more")
  end

  it "is read only: never changed or deleted" do
    review = create(:performance_review, employee:, review_cycle: cycle)

    expect(review).to be_readonly
    expect { described_class.update_all(promoted: true) }.to raise_error(ActiveRecord::StatementInvalid, /cannot be changed/)
  end
end
