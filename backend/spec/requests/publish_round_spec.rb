require "rails_helper"

RSpec.describe "Publish a raise round", type: :request do
  before do
    ReferenceData.load!
    SampleData::Generator.new(count: 20, as_of: Date.new(2026, 12, 23), random: Random.new(42), people: PlayPeople::LIST).write!
    default = RatingLevel.by_score.map do |l|
      { rating_level_id: l.id, raise_percent: SampleData::PAST_RAISE_PERCENT[l.score],
        promotion_extra_percent: l.promotion_allowed? ? 5 : nil, bonus_percent: SampleData::PAST_BONUS_PERCENT[l.score],
        rsu_percent: SampleData::PAST_RSU_PERCENT[l.score] }
    end
    RaiseRuleSet.new(review_cycle: cycle, user: User.first, default:, exceptions: []).save
  end

  let(:cycle) { ReviewCycle.find_by!(status: "draft") }

  it "previews who gets what, by currency, without saving anything" do
    expect { get "/api/review_cycles/#{cycle.id}/publication" }.not_to change(SalaryHistory, :count)

    body = response.parsed_body
    expect(body).to include("problems" => [], "people" => 14, "promotions" => 3, "unchanged" => 1)
    expect(body["by_currency"].map { |c| [ c["currency"], c["people"] ] }).to eq(
      [ [ "CAD", 2 ], [ "EUR", 2 ], [ "GBP", 2 ], [ "INR", 5 ], [ "SGD", 1 ], [ "USD", 2 ] ]
    )
    arjun = body["lines"].find { |l| l["full_name"] == "Arjun Das" }
    expect(arjun).to include("score" => 6, "half" => true, "percent" => 2.5, "promoted" => false)
    expect(arjun["salary_after"]).to be_a(Float).or be_a(Integer)
  end

  it "publishes: adds the lines and marks the cycle raised; a second try is refused" do
    expect { post "/api/review_cycles/#{cycle.id}/publish" }.to change(SalaryHistory, :count).by(14)
    expect(response).to have_http_status(:created)
    expect(response.parsed_body["review_cycle"]).to include("status" => "raised")

    post "/api/review_cycles/#{cycle.id}/publish"
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"]).to eq([ "FY 2026–27 is already published" ])
  end
end
