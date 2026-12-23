require "rails_helper"

RSpec.describe "Raise rounds", type: :request do
  before { ReferenceData.load! }

  let(:cycle) { create(:review_cycle, created_by: User.first) } # raise on 1 Apr 2027
  let(:india) { Country.find_by!(code: "IN") }
  let(:germany) { Country.find_by!(code: "DE") }

  def rated(score, country: india, joined_on: Date.new(2020, 1, 1), last_working_day: nil, promoted: false)
    person = create(:employee, :with_salary, country:, joined_on:, last_working_day:)
    create(:performance_review, review_cycle: cycle, employee: person, promoted:,
                                rating_level: RatingLevel.find_by!(score:))
  end

  before do
    rated(9, promoted: true)
    rated(7)
    rated(7, country: germany)
    rated(8, last_working_day: Date.new(2027, 2, 28))                 # on notice
    rated(9, last_working_day: Date.new(2027, 5, 29))                 # leaves within 60 days of the raise
    rated(6, last_working_day: Date.new(2027, 6, 1))                  # leaves later: in the round
    rated(8, joined_on: Date.new(2026, 10, 2))                        # under 6 months
    rated(8, joined_on: Date.new(2026, 10, 1))                        # exactly 6 months: in
    create(:employee, employment_type: "contractor", joined_on: Date.new(2022, 1, 1))
  end

  it "counts who is in the round and who is left out, and why" do
    get "/api/review_cycles/#{cycle.id}"

    round = response.parsed_body["round"]
    expect(round.slice("rated", "in_round", "promoted", "contractors"))
      .to eq("rated" => 8, "in_round" => 5, "promoted" => 1, "contractors" => 1)
    expect(round["left_out"]).to eq("on_notice" => 2, "too_new" => 1)
    expect(round["joined_before"]).to eq("2026-10-01")
    expect(round["by_country"]).to contain_exactly(
      { "country_id" => india.id, "people" => 4, "by_score" => { "6" => 1, "7" => 1, "8" => 1, "9" => 1 } },
      { "country_id" => germany.id, "people" => 1, "by_score" => { "7" => 1 } }
    )
    # Each department carries its ratings too, for the switch on the page.
    expect(round["by_department"].map { |d| d["by_score"].values.sum }).to eq(round["by_department"].map { |d| d["people"] })
    expect(round["by_department"].flat_map { |d| d["by_score"].to_a }.group_by(&:first).transform_values { |v| v.sum(&:last) })
      .to eq("6" => 1, "7" => 2, "8" => 1, "9" => 1)
    expect(response.parsed_body["rules"]).to be_nil
  end

  context "when the manager gave no rating" do
    def unrated(**dates) = create(:employee, :with_salary, country: india, joined_on: Date.new(2020, 1, 1), **dates)

    before do
      unrated                                                  # working on the raise date: counts as rated 6
      unrated(last_working_day: Date.new(2027, 5, 1))           # on notice: leaves within 60 days of the raise
      unrated(last_working_day: Date.new(2026, 6, 30))          # left before the raise: not looked at
      unrated(joined_on: Date.new(2027, 5, 1))                  # joins after the raise: not looked at
    end

    it "counts them in a draft cycle as rated 6, not promoted" do
      get "/api/review_cycles/#{cycle.id}"

      round = response.parsed_body["round"]
      expect(round.slice("rated", "in_round", "not_rated", "default_score", "promoted"))
        .to eq("rated" => 8, "in_round" => 6, "not_rated" => 1, "default_score" => 6, "promoted" => 1)
      expect(round["left_out"]).to eq("on_notice" => 3, "too_new" => 1)
      expect(round["by_country"].find { |c| c["country_id"] == india.id }["by_score"]).to eq("6" => 2, "7" => 1, "8" => 1, "9" => 1)
    end

    it "leaves a published cycle as it was published: rated people only" do
      cycle.update!(status: "raised")
      get "/api/review_cycles/#{cycle.id}"

      expect(response.parsed_body["round"].slice("in_round", "not_rated")).to eq("in_round" => 5, "not_rated" => 0)
    end
  end

  it "lists each cycle with the people in its round" do
    get "/api/review_cycles"

    expect(response.parsed_body["review_cycles"].first.values_at("reviews", "in_round")).to eq([ 8, 5 ])
  end

  it "answers 404 for a cycle that doesn't exist" do
    get "/api/review_cycles/999"
    expect(response).to have_http_status(:not_found)
  end
end
