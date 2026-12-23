require "rails_helper"

RSpec.describe RaiseRule do
  let(:cycle) { create(:review_cycle) }
  let(:india) { create(:country) }
  let(:engineering) { create(:department) }
  let(:nine) { create(:rating_level, score: 9, label: "Beyond expectations") }
  let(:seven) { create(:rating_level, score: 7, label: "Met some expectations") }

  def rule(**attrs)
    build(:raise_rule, review_cycle: cycle, country: india, department: engineering, rating_level: nine, **attrs)
  end

  it "needs a country, department and rating, and a raise from 0 to 100%" do
    expect(rule).to be_valid
    expect(rule(department: nil)).not_to be_valid
    expect(rule(raise_percent: nil).tap(&:valid?).errors[:raise_percent]).to include("can't be blank")
    expect(rule(raise_percent: 101)).not_to be_valid
    expect(rule(raise_percent: -1)).not_to be_valid
    expect(rule(raise_percent: 0)).to be_valid
    expect(rule(raise_percent: 12.5)).to be_valid
    expect(rule(raise_percent: 12.345).tap(&:valid?).errors[:raise_percent]).to include("can have at most 2 decimals")
  end

  it "needs a promotion raise for ratings 8 to 10, and refuses one below 8" do
    expect(rule(promotion_extra_percent: nil).tap(&:valid?).errors[:promotion_extra_percent]).to include("is needed for rating 9")
    expect(rule(rating_level: seven, promotion_extra_percent: nil)).to be_valid
    expect(rule(rating_level: seven, promotion_extra_percent: 5).tap(&:valid?).errors[:promotion_extra_percent].first)
      .to match(/isn't allowed for rating 7/)
  end

  it "can't be added to a raised cycle" do
    raised = create(:review_cycle, :raised)

    change = rule(review_cycle: raised)
    expect(change).not_to be_valid
    expect(change.errors[:base]).to include("FY 2025–26 is already raised: its rules can't change")
  end

  it "applying again adds a row that replaces the earlier one, which stays" do
    first = rule(raise_percent: 14).tap(&:save!)
    second = rule(raise_percent: 15).tap(&:save!)
    other = rule(rating_level: seven, raise_percent: 7).tap(&:save!)

    expect(described_class.count).to eq(3)
    expect(described_class.current).to contain_exactly(second, other)
    expect(second.replaced_rule).to eq(first)
    expect(first.replaced_rule).to be_nil
  end

  it "is never changed or deleted" do
    saved = rule.tap(&:save!)

    expect(saved).to be_readonly
    expect { described_class.where(id: saved.id).update_all(raise_percent: 1) }.to raise_error(ActiveRecord::StatementInvalid, /cannot be changed/)
    expect { described_class.where(id: saved.id).delete_all }.to raise_error(ActiveRecord::StatementInvalid, /cannot be deleted/)
  end
end
