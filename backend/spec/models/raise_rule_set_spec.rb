require "rails_helper"

RSpec.describe RaiseRuleSet do
  before { ReferenceData.load! }

  let(:hr) { User.first }
  let(:cycle) { create(:review_cycle, created_by: hr) }
  let(:level) { RatingLevel.all.index_by(&:score) }
  let(:india) { Country.find_by!(code: "IN") }
  let(:germany) { Country.find_by!(code: "DE") }
  let(:engineering) { Department.find_by!(name: "Engineering") }
  let(:default) do
    { 5 => [ 0, nil ], 6 => [ 5, nil ], 7 => [ 7, nil ], 8 => [ 10, 5 ], 9 => [ 14, 5 ], 10 => [ 18, 5 ] }.map do |score, (raise, promo)|
      { rating_level_id: level[score].id, raise_percent: raise, promotion_extra_percent: promo }
    end
  end

  def apply(exceptions = [], default: self.default, on: cycle)
    described_class.new(review_cycle: on, user: hr, default:, exceptions:).tap(&:save)
  end

  def exception(scores, raise, promo = nil, countries: [], departments: [])
    { rating_level_ids: scores.map { |s| level[s].id }, country_ids: countries.map(&:id),
      department_ids: departments.map(&:id), raise_percent: raise, promotion_extra_percent: promo }
  end

  def bonus_and_rsu(country, department, score)
    rule = RaiseRule.current.find_by!(review_cycle: cycle, country:, department:, rating_level: level[score])
    [ rule.bonus_percent.to_f, rule.rsu_amount.to_f ]
  end

  def in_force(country, department, score)
    rule = RaiseRule.current.find_by!(review_cycle: cycle, country:, department:, rating_level: level[score])
    [ rule.raise_percent.to_f, rule.promotion_extra_percent&.to_f ]
  end

  it "applies the default to every country, department and rating: one batch, 6 lines, 288 rules" do
    set = apply

    expect(set.result.rules_changed).to eq(288)
    expect(RaiseRuleBatch.count).to eq(1)
    expect(set.result.batch.lines.map(&:kind)).to eq(%w[default] * 6)
    expect(in_force(germany, engineering, 9)).to eq([ 14.0, 5.0 ])
    expect(in_force(india, engineering, 7)).to eq([ 7.0, nil ])
  end

  it "sets the bonus % and the RSU amount per tile, each in its country's currency, none when left out" do
    with_bonus = default.map do |row|
      row[:raise_percent].zero? ? row : row.merge(bonus_percent: 8, rsu_amounts: { germany.id.to_s => "60000" })
    end
    apply(default: with_bonus)
    set = apply([ exception([ 9, 10 ], 14, 5, countries: [ india ]).merge(bonus_percent: 12, rsu_amounts: { india.id => 10_000_000.5 }) ],
                default: with_bonus)

    expect(set.result.rules_changed).to eq(16)
    expect(bonus_and_rsu(india, engineering, 9)).to eq([ 12.0, 10_000_000.5 ])
    expect(bonus_and_rsu(germany, engineering, 9)).to eq([ 8.0, 60_000.0 ])
    expect(bonus_and_rsu(india, engineering, 8)).to eq([ 8.0, 0.0 ])
    expect(bonus_and_rsu(germany, engineering, 5)).to eq([ 0.0, 0.0 ])
    expect(in_force(india, engineering, 9)).to eq([ 14.0, 5.0 ])
  end

  it "refuses a bonus or RSU without a raise, and an RSU for a country the rule doesn't cover" do
    set = apply([ exception([ 7 ], 0).merge(bonus_percent: 5, rsu_amounts: { india.id => 100 }),
                  exception([ 9 ], 14, 5, countries: [ india ]).merge(rsu_amounts: { germany.id => 100 }),
                  exception([ 9 ], 14, 5).merge(rsu_amounts: { india.id => "12.345" }) ])

    expect(set.errors[:exceptions]).to eq(0 => [ "Bonus % needs a raise: no bonus without one",
                                                 "RSU amounts need a raise: no RSU without one" ],
                                          1 => [ "RSU amounts name a country this rule doesn't cover" ],
                                          2 => [ "RSU amounts can have at most 2 decimals" ])
    expect(RaiseRuleBatch.count).to eq(0)
  end

  it "lets a later exception win, and saves only the rules that change" do
    apply
    set = apply([ exception([ 9 ], 12, 5, countries: [ germany ]), exception([ 9, 10 ], 16, 6, countries: [ india, germany ], departments: [ engineering ]) ])

    expect(set.result.rules_changed).to eq(8 + 2 + 1) # Germany 9 in 8 departments, India Eng 9 and 10, Germany Eng 10
    expect(in_force(germany, engineering, 9)).to eq([ 16.0, 6.0 ])
    expect(in_force(germany, Department.find_by!(name: "Sales"), 9)).to eq([ 12.0, 5.0 ])
    expect(in_force(india, Department.find_by!(name: "Sales"), 9)).to eq([ 14.0, 5.0 ])
    expect(RaiseRule.current.find_by!(country: india, department: engineering, rating_level: level[10]).raise_rule_line.position).to eq(8)
    expect(RaiseRule.count).to eq(288 + 11)
  end

  it "puts tiles back to the default when an exception is taken out, by adding rows" do
    apply
    apply([ exception([ 9 ], 12, 5, countries: [ germany ]) ])
    set = apply

    expect(set.result.rules_changed).to eq(8)
    expect(in_force(germany, engineering, 9)).to eq([ 14.0, 5.0 ])
  end

  it "refuses a rule set that is already in force" do
    apply
    set = apply

    expect(set.result).to be_nil
    expect(set.full_messages).to eq([ "Nothing to apply: these rules are already in force" ])
  end

  it "refuses a raised cycle" do
    raised = create(:review_cycle, :raised, created_by: hr)

    set = apply(on: raised)

    expect(set.full_messages).to eq([ "FY 2025–26 is already raised: its rules can't change" ])
    expect(RaiseRuleBatch.count).to eq(0)
  end

  it "says what is wrong with each default rating and exception, and saves nothing" do
    broken = default.map { |row| row[:rating_level_id] == level[9].id ? row.merge(promotion_extra_percent: nil) : row }
    broken = broken.map { |row| row[:rating_level_id] == level[6].id ? row.merge(raise_percent: 12.345) : row }
    set = apply([ exception([ 7 ], 7, 5), exception([], 3), exception([ 9 ], 12, 5, countries: [ Country.new(id: 999) ]) ], default: broken)

    expect(set.errors[:default]).to eq(
      6 => [ "Raise percent can have at most 2 decimals" ],
      9 => [ "Promotion extra percent is needed for ratings 8 and above" ]
    )
    expect(set.errors[:exceptions][0]).to eq([ "Promotion extra percent isn't allowed: a promotion needs 8 or more" ])
    expect(set.errors[:exceptions][1]).to include("Rating level ids needs at least one rating")
    expect(set.errors[:exceptions][2]).to eq([ "Country ids names a row that doesn't exist" ])
    expect(RaiseRuleBatch.count).to eq(0)
  end

  it "needs a raise for every rating in the default" do
    set = apply(default: default.first(5))

    expect(set.errors[:default][10]).to include("Raise percent can't be blank")
  end
end
