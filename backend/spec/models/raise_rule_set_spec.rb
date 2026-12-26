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
    { 6 => [ 5, nil ], 7 => [ 7, nil ], 8 => [ 10, 5 ], 9 => [ 14, 5 ], 10 => [ 18, 5 ] }.map do |score, (raise, promo)|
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

  def parts(country, department, score)
    rule = RaiseRule.current.find_by!(review_cycle: cycle, country:, department:, rating_level: level[score])
    [ rule.raise_percent.to_f, rule.promotion_extra_percent&.to_f, rule.rsu_amount.to_f, rule.variable_pay_amount.to_f ]
  end

  def in_force(country, department, score)
    rule = RaiseRule.current.find_by!(review_cycle: cycle, country:, department:, rating_level: level[score])
    [ rule.raise_percent.to_f, rule.promotion_extra_percent&.to_f ]
  end

  it "applies the default to every country, department and rating: one batch, 5 lines, 240 rules" do
    set = apply

    expect(set.result.rules_changed).to eq(240)
    expect(RaiseRuleBatch.count).to eq(1)
    expect(set.result.batch.lines.map(&:kind)).to eq(%w[default] * 5)
    expect(in_force(germany, engineering, 9)).to eq([ 14.0, 5.0 ])
    expect(in_force(india, engineering, 7)).to eq([ 7.0, nil ])
  end

  it "lets an override set only some parts: the rest stay as before" do
    apply
    set = apply([ { rating_level_ids: [ level[10].id ], country_ids: [ india.id ], department_ids: [], variable_pay_amount: 500_000 },
                  { rating_level_ids: [ level[9].id ], country_ids: [ germany.id ], department_ids: [ engineering.id ], rsu_amount: 4_000, raise_percent: "" },
                  { rating_level_ids: [ level[10].id ], country_ids: [ india.id ], department_ids: [ engineering.id ], rsu_amount: 200_000, raise_percent: "" } ])

    expect(set.errors.values).to all(be_empty)
    expect(parts(india, engineering, 10)).to eq([ 18.0, 5.0, 200_000.0, 500_000.0 ])
    expect(parts(india, Department.find_by!(name: "Sales"), 10)).to eq([ 18.0, 5.0, 0.0, 500_000.0 ])
    expect(parts(germany, engineering, 9)).to eq([ 14.0, 5.0, 4_000.0, 0.0 ])
    expect(parts(germany, Department.find_by!(name: "Sales"), 10)).to eq([ 18.0, 5.0, 0.0, 0.0 ])
  end

  describe "what a country changes" do
    let(:sales) { Department.find_by!(name: "Sales") }

    def apply_with(countries, exceptions = [], default: self.default)
      described_class.new(review_cycle: cycle, user: hr, default:, countries:, exceptions:).tap(&:save)
    end

    it "wins over the default in that country only, and an override wins over it, wherever each was typed" do
      set = apply_with([ { country_id: india.id, rating_level_id: level[9].id, raise_percent: 16 } ],
                       [ exception([ 9 ], 18, countries: [ india ], departments: [ engineering ]) ])

      expect(set.result.batch.lines.map(&:kind)).to eq(%w[default] * 5 + %w[country exception])
      expect(in_force(india, sales, 9)).to eq([ 16.0, 5.0 ])
      expect(in_force(india, engineering, 9)).to eq([ 18.0, 5.0 ])
      expect(in_force(germany, sales, 9)).to eq([ 14.0, 5.0 ])
    end

    it "keeps only what it changes: the rest follows the default when that changes later" do
      india_nine = [ { country_id: india.id, rating_level_id: level[9].id, raise_percent: 16, promotion_extra_percent: "" } ]
      apply_with(india_nine)
      higher = default.map { |row| row[:rating_level_id] == level[9].id ? row.merge(raise_percent: 15, promotion_extra_percent: 7) : row }
      apply_with(india_nine, default: higher)

      expect(in_force(india, sales, 9)).to eq([ 16.0, 7.0 ])
      expect(in_force(germany, sales, 9)).to eq([ 15.0, 7.0 ])
    end

    it "says which country and rating is wrong, and saves nothing" do
      set = apply_with([ { country_id: india.id, rating_level_id: level[9].id, raise_percent: 12.345 } ])

      expect(set.errors[:base]).to eq([ "India, rating 9: Raise percent can have at most 2 decimals" ])
      expect(RaiseRuleBatch.count).to eq(0)
    end
  end

  it "takes variable pay only in an override for exactly one country" do
    with_pay = default.map { |row| row.merge(variable_pay_amount: 100) }
    two = { rating_level_ids: [ level[10].id ], country_ids: [ india.id, germany.id ], department_ids: [], variable_pay_amount: 100 }
    anywhere = two.merge(country_ids: [])

    expect(apply(default: with_pay).errors[:default][10]).to include("Variable pay amount can't be in the default: an amount needs one country")
    expect(apply([ two, anywhere ]).errors[:exceptions]).to eq(
      0 => [ "Variable pay amount needs exactly one country, for its money", "An override is for one country, or every country" ],
      1 => [ "Variable pay amount needs exactly one country, for its money" ]
    )
    expect(RaiseRuleBatch.count).to eq(0)
  end

  it "takes RSUs, a fixed value, only in an override for exactly one country, the same as variable pay" do
    anywhere = { rating_level_ids: [ level[10].id ], country_ids: [], department_ids: [], rsu_amount: 5_000 }

    expect(apply(default: default.map { |row| row.merge(rsu_amount: 5_000) }).errors[:default][10])
      .to include("RSU amount can't be in the default: an amount needs one country")
    apply
    expect(apply([ anywhere ]).errors[:exceptions]).to eq(0 => [ "RSU amount needs exactly one country, for its money" ])

    apply([ anywhere.merge(country_ids: [ germany.id ]) ])
    expect(parts(germany, engineering, 10)).to eq([ 18.0, 5.0, 5_000.0, 0.0 ])
    expect(parts(india, engineering, 10)).to eq([ 18.0, 5.0, 0.0, 0.0 ])
  end

  it "refuses an override that sets nothing" do
    set = apply([ { rating_level_ids: [ level[9].id ], country_ids: [], department_ids: [], raise_percent: "", rsu_amount: nil } ])

    expect(set.errors[:exceptions]).to eq(0 => [ "Set at least one of raise, promotion, variable pay or RSUs" ])
  end

  it "refuses RSUs or variable pay where there is no raise" do
    no_raise = default.map { |row| row[:rating_level_id] == level[6].id ? row.merge(raise_percent: 0) : row }
    set = apply([ { rating_level_ids: [ level[6].id ], country_ids: [ india.id ], department_ids: [], variable_pay_amount: 1_000 },
                  { rating_level_ids: [ level[6].id ], country_ids: [ germany.id ], department_ids: [], rsu_amount: 5_000 } ], default: no_raise)

    expect(set.errors[:base]).to eq([ "Rating 6 gets no raise, so it can't get RSUs or variable pay" ])
    expect(RaiseRuleBatch.count).to eq(0)
  end

  it "lets a later exception win, and saves only the rules that change" do
    apply
    set = apply([ exception([ 9 ], 12, 5, countries: [ germany ]),
                  exception([ 9 ], 16, 6, countries: [ india ], departments: [ engineering ]),
                  exception([ 9 ], 16, 6, countries: [ germany ], departments: [ engineering ]),
                  exception([ 10 ], 16, 6, countries: [ india ], departments: [ engineering ]),
                  exception([ 10 ], 16, 6, countries: [ germany ], departments: [ engineering ]) ])

    expect(set.result.rules_changed).to eq(8 + 2 + 1) # Germany 9 in 8 departments, India Eng 9 and 10, Germany Eng 10
    expect(in_force(germany, engineering, 9)).to eq([ 16.0, 6.0 ])
    expect(in_force(germany, Department.find_by!(name: "Sales"), 9)).to eq([ 12.0, 5.0 ])
    expect(in_force(india, Department.find_by!(name: "Sales"), 9)).to eq([ 14.0, 5.0 ])
    expect(RaiseRule.current.find_by!(country: india, department: engineering, rating_level: level[10]).raise_rule_line.position).to eq(9)
    expect(RaiseRule.count).to eq(240 + 11)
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
    set = apply(default: default.first(4))

    expect(set.errors[:default][10]).to include("Raise percent can't be blank")
  end
end
