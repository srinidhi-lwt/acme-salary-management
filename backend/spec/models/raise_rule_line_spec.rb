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

  it "stores its lists as JSON" do
    line = create(:raise_rule_line, kind: "exception", rating_level_ids: [ nine.id ], country_ids: [ india.id ], department_ids: [ engineering.id ])

    raw = described_class.connection.select_one("SELECT rating_level_ids, country_ids FROM raise_rule_lines WHERE id = #{line.id}")
    expect(raw).to eq("rating_level_ids" => "[#{nine.id}]", "country_ids" => "[#{india.id}]")
  end
end
