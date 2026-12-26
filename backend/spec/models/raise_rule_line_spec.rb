require "rails_helper"

RSpec.describe RaiseRuleLine do
  let(:nine) { create(:rating_level, score: 9, label: "Beyond expectations") }
  let(:india) { create(:country) }
  let(:engineering) { create(:department) }

  it "covers its ratings, in its countries and departments, or every one when none are named" do
    line = build(:raise_rule_line, kind: "exception", rating_level_ids: [ nine.id ], country_ids: [ india.id ], department_ids: [])

    expect(line.covers?(india.id, engineering.id, nine.id)).to be(true)
    expect(line.covers?(india.id + 1, engineering.id, nine.id)).to be(false)
    expect(line.covers?(india.id, engineering.id, nine.id + 1)).to be(false)
  end

  it "keeps a default line to one rating for every country and department" do
    line = build(:raise_rule_line, kind: "default", rating_level_ids: [ nine.id ], country_ids: [ india.id ])

    expect(line).not_to be_valid
    expect(line.errors[:base]).to include("A default line is one rating for every country and department")
  end

  it "keeps a country line to one rating in one country, for every department, and percentages only" do
    good = { kind: "country", rating_level_ids: [ nine.id ], country_ids: [ india.id ], department_ids: [], raise_percent: 16 }

    expect(build(:raise_rule_line, **good)).to be_valid
    expect(build(:raise_rule_line, **good, country_ids: []).tap(&:valid?).errors[:base]).to eq([ "A country line is one rating in one country, for every department" ])
    expect(build(:raise_rule_line, **good, department_ids: [ engineering.id ])).not_to be_valid
    expect(build(:raise_rule_line, **good, rsu_amount: 100).tap(&:valid?).errors[:rsu_amount]).to eq([ "can't be in a country's own rules: use an override" ])
  end

  it "keeps an override to one rating and one country, in as many departments as it names" do
    ten = create(:rating_level, score: 10, label: "Needle mover")
    two = build(:raise_rule_line, kind: "exception", rating_level_ids: [ nine.id, ten.id ], country_ids: [ india.id ], raise_percent: 12)

    expect(two).not_to be_valid
    expect(two.errors[:base]).to include("An override is for one rating")
    germany = create(:country, name: "Germany", code: "DE", currency: "EUR")
    both = build(:raise_rule_line, kind: "exception", rating_level_ids: [ nine.id ], country_ids: [ india.id, germany.id ], raise_percent: 12)
    expect(both).not_to be_valid
    expect(both.errors[:base]).to include("An override is for one country, or every country")
    sales = create(:department, name: "Sales")
    expect(build(:raise_rule_line, kind: "exception", rating_level_ids: [ nine.id ], country_ids: [ india.id ], department_ids: [ engineering.id, sales.id ], raise_percent: 12).errors[:base]).to be_empty
  end

  it "stores its lists as JSON" do
    line = create(:raise_rule_line, kind: "exception", rating_level_ids: [ nine.id ], country_ids: [ india.id ], department_ids: [ engineering.id ])

    raw = described_class.connection.select_one("SELECT rating_level_ids, country_ids FROM raise_rule_lines WHERE id = #{line.id}")
    expect(raw).to eq("rating_level_ids" => "[#{nine.id}]", "country_ids" => "[#{india.id}]")
  end
end
