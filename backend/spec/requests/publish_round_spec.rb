require "rails_helper"

RSpec.describe "Publish a raise round", type: :request do
  before do
    ReferenceData.load!
    SampleData::Generator.new(count: 20, as_of: Date.new(2026, 12, 23), random: Random.new(42), people: PlayPeople::LIST).write!
    RaiseRuleSet.new(review_cycle: cycle, user: User.first, default: SampleData.past_default, exceptions: []).save
  end

  let(:cycle) { ReviewCycle.find_by!(status: "draft") }

  it "previews who gets what, by currency, without saving anything" do
    expect { get "/api/review_cycles/#{cycle.id}/publication" }.not_to change(SalaryHistory, :count)

    body = response.parsed_body
    expect(body).to include("problems" => [], "people" => 14, "promotions" => 4, "unchanged" => 1)
    expect(body["by_currency"].map { |c| [ c["currency"], c["people"] ] }).to eq(
      [ [ "INR", 9 ], [ "USD", 5 ] ]
    )
    arjun = body["lines"].find { |l| l["full_name"] == "Arjun Das" }
    expect(arjun).to include("score" => 10, "half" => true, "percent" => 11.5, "promoted" => true)
    expect(arjun["rsu"]).to eq((arjun["salary_before"] * 0.05).round(2))
    expect(arjun["salary_after"]).to be_a(Float).or be_a(Integer)
  end

  it "narrows the figures, totals and lines to a country and a department; publishing stays whole" do
    india = Country.find_by!(code: "IN")
    engineering = Department.find_by!(name: "Engineering")

    get "/api/review_cycles/#{cycle.id}/publication", params: { country_id: india.id, department_id: engineering.id }

    body = response.parsed_body
    expect(body["lines"].map { |l| [ l["full_name"], l["department"] ] }).to contain_exactly([ "Aarav Sharma", "Engineering" ],
                                                                                           [ "Arjun Das", "Engineering" ],
                                                                                           [ "Sneha Reddy", "Engineering" ])
    expect(body).to include("all_people" => 14, "people" => 3, "promotions" => 1, "unchanged" => 0)
    expect(body["by_currency"].map { |c| [ c["currency"], c["people"] ] }).to eq([ [ "INR", 3 ] ])

    get "/api/review_cycles/#{cycle.id}/publication", params: { country_id: Country.find_by!(code: "US").id }
    expect(response.parsed_body).to include("people" => 5, "unchanged" => 1) # Jacob Miller, rated 5
    expect(body["countries"]).to include("id" => india.id, "name" => "India", "people" => 9)
    expect(body["departments"].sum { |d| d["people"] }).to eq(14)
  end

  it "gives someone with no rating the rating 6 rule, not promoted" do
    ravi = create(:employee, :with_salary, full_name: "Ravi Kumar", country: Country.find_by!(code: "IN"),
                                           joined_on: Date.new(2020, 1, 1), job_title: JobTitle.order(:id).first)
    base = ravi.salary_histories.last

    get "/api/review_cycles/#{cycle.id}/publication"

    line = response.parsed_body["lines"].find { |l| l["full_name"] == "Ravi Kumar" }
    six = SampleData.past_default.find { |d| d[:rating_level_id] == RatingLevel.find_by!(score: 6).id }
    expect(line).to include("score" => 6, "rated" => false, "promoted" => false, "percent" => six[:raise_percent].to_f)
    expect(line["salary_after"]).to eq((base.annual_salary * (100 + six[:raise_percent]) / 100).round(2).to_f)
    expect(response.parsed_body).to include("not_rated" => 1, "all_people" => 15)
  end

  it "publishes: adds the lines and marks the cycle raised; a second try is refused" do
    expect { post "/api/review_cycles/#{cycle.id}/publish" }.to change(SalaryHistory, :count).by(14)
    expect(response).to have_http_status(:created)
    expect(response.parsed_body["review_cycle"]).to include("status" => "raised")

    post "/api/review_cycles/#{cycle.id}/publish"
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"]).to eq([ "FY 2026–27 is already published" ])
  end

  it "shows a published cycle's pay changes from the saved lines: the same as the review before publishing" do
    india = Country.find_by!(code: "IN").id
    reviewed = [ {}, { country_id: india } ].map do |params|
      get "/api/review_cycles/#{cycle.id}/publication", params: params
      response.parsed_body
    end
    expect(reviewed.first["published"]).to be_nil

    post "/api/review_cycles/#{cycle.id}/publish"
    cycle.update_column(:updated_at, 1.day.from_now) # rules move on; the saved lines don't

    published = [ {}, { country_id: india } ].map do |params|
      get "/api/review_cycles/#{cycle.id}/publication", params: params
      response.parsed_body
    end
    expect(published.map { |body| body.except("published") }).to eq(reviewed.map { |body| body.except("published") })
    expect(published.first["published"]).to include("by" => User.first.name)
    expect(Time.zone.parse(published.first.dig("published", "at"))).to be_within(1.minute).of(Time.current)
  end

  it "keeps a published cycle's pay changes as saved, even if its rules could change" do
    post "/api/review_cycles/#{cycle.id}/publish"
    kavya = SalaryHistory.find_by!(review_cycle: cycle, employee: Employee.find_by!(full_name: "Kavya Iyer"))
    RaiseRule.without_guard { RaiseRule.where(review_cycle: cycle).delete_all }

    get "/api/review_cycles/#{cycle.id}/publication"
    line = response.parsed_body["lines"].find { |l| l["full_name"] == "Kavya Iyer" }
    expect(line).to include("salary_after" => kavya.annual_salary.to_f, "promoted" => true, "score" => 10)
    expect(response.parsed_body["problems"]).to eq([])
  end
end
