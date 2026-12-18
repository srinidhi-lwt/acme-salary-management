require "rails_helper"

RSpec.describe "Filter options API", type: :request do
  before { ReferenceData.load! }

  it "lists countries with currency, and departments with their job titles in promotion order" do
    get "/api/filter_options"

    body = response.parsed_body
    expect(response).to have_http_status(:ok)
    expect(body["countries"]).to include({ "code" => "IN", "name" => "India", "currency" => "INR" })
    expect(body["countries"].size).to eq(6)

    engineering = body["departments"].find { |d| d["name"] == "Engineering" }
    expect(engineering["job_titles"].map { |t| t["title"] }).to eq(
      [ "Software Engineer", "Senior Software Engineer", "Lead Engineer", "Engineering Manager", "Engineering Director" ]
    )
  end
end
