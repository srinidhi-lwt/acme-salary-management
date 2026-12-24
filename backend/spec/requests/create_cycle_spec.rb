require "rails_helper"

RSpec.describe "Create an appraisal cycle", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  after { travel_back }
  before do
    ReferenceData.load!
    SampleData::Generator.new(count: 20, as_of: Date.new(2026, 12, 23), random: Random.new(42), people: PlayPeople::LIST,
                              cycles: false).write!
    travel_to Date.new(2026, 12, 23)
  end

  it "offers FY 2023–24 to next year, then creates a draft with its ratings from Performance management's file" do
    get "/api/review_cycles"
    expect(response.parsed_body).to include("review_cycles" => [], "years_to_create" => [ 2023, 2024, 2025, 2026, 2027 ])

    post "/api/review_cycles", params: { start_year: 2026 }

    expect(response).to have_http_status(:created)
    expect(response.parsed_body["review_cycle"]).to include("name" => "FY 2026–27", "starts_on" => "2026-04-01",
                                                            "ends_on" => "2027-03-31", "raise_effective_on" => "2027-04-01",
                                                            "status" => "draft")
    expect(response.parsed_body["ratings"]).to eq("loaded" => 17, "skipped" => 0)

    reviews = PerformanceReview.joins(:employee, :rating_level).pluck("employees.full_name", "rating_levels.score", :promoted)
    expect(reviews).to include([ "Jacob Miller", 5, false ], [ "Kavya Iyer", 10, true ])
    expect(reviews.count { |*, promoted| promoted }).to eq(4)

    get "/api/review_cycles"
    expect(response.parsed_body["years_to_create"]).to eq([ 2023, 2024, 2025, 2027 ])
  end

  it "creates next year's cycle with no ratings when the file has none: everyone counts as 6" do
    post "/api/review_cycles", params: { start_year: 2027 }

    expect(response.parsed_body["ratings"]).to eq("loaded" => 0, "skipped" => 0)
    get "/api/review_cycles/#{response.parsed_body.dig('review_cycle', 'id')}"
    expect(response.parsed_body["round"]).to include("rated" => 0, "not_rated" => response.parsed_body.dig("round", "in_round"))
  end

  it "creates a past year's cycle with its ratings: FY 2023–24" do
    post "/api/review_cycles", params: { start_year: 2023 }

    expect(response).to have_http_status(:created)
    expect(response.parsed_body["review_cycle"]).to include("name" => "FY 2023–24", "raise_effective_on" => "2024-04-01")
    expect(response.parsed_body["ratings"]).to eq("loaded" => 16, "skipped" => 0)
  end

  it "refuses a year that exists or is outside FY 2023–24 to next year" do
    post "/api/review_cycles", params: { start_year: 2026 }
    post "/api/review_cycles", params: { start_year: 2026 }
    expect(response).to have_http_status(:unprocessable_content)

    [ 2022, 2028 ].each do |year|
      post "/api/review_cycles", params: { start_year: year }
      expect(response).to have_http_status(:unprocessable_content)
    end
    expect(response.parsed_body["errors"]).to eq([ "Pick a year from FY 2023–24 to next year, one without a cycle" ])
    expect(ReviewCycle.count).to eq(1)
  end
end
