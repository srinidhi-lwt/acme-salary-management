require "rails_helper"

RSpec.describe "Raise rules", type: :request do
  let!(:hr) { create(:user) }
  let(:cycle) { create(:review_cycle) }
  let(:india) { create(:country) }
  let(:engineering) { create(:department) }
  let(:nine) { create(:rating_level, score: 9, label: "Beyond expectations") }
  let(:seven) { create(:rating_level, score: 7, label: "Met some expectations") }
  let(:path) { "/api/review_cycles/#{cycle.id}/raise_rules" }

  def apply(**attrs)
    post path, params: { country_id: india.id, department_id: engineering.id, rating_level_id: nine.id,
                         raise_percent: 14, promotion_extra_percent: 5, **attrs }, as: :json
  end

  it "applies a rule: one new row, by the HR user, and nothing else changes" do
    employee = create(:employee, :with_salary)

    expect { apply }.to change(RaiseRule, :count).by(1)
    expect(SalaryHistory.count).to eq(1)

    expect(response).to have_http_status(:created)
    expect(response.parsed_body["rule"]).to include("raise_percent" => 14.0, "promotion_extra_percent" => 5.0,
                                                    "created_by" => "Meera Iyer", "current" => true)
    expect(response.parsed_body["replaced"]).to be_nil
    expect(employee.salary_histories.count).to eq(1)
  end

  it "applying the same country, department and rating again replaces the rule and keeps the old row" do
    apply(raise_percent: 14)
    apply(raise_percent: 15.5)

    expect(response.parsed_body["replaced"]).to include("raise_percent" => 14.0)
    get path
    body = response.parsed_body
    expect(body["rules"].map { |r| r["raise_percent"] }).to eq([ 15.5 ])
    expect(body["changes"].map { |r| [ r["raise_percent"], r["current"] ] }).to eq([ [ 15.5, true ], [ 14.0, false ] ])
  end

  it "says what is wrong, by field" do
    apply(department_id: nil, raise_percent: "lots", rating_level_id: seven.id, promotion_extra_percent: 5)

    expect(response).to have_http_status(:unprocessable_content)
    fields = response.parsed_body["field_errors"]
    expect(fields["department"]).to include("Department must exist")
    expect(fields["raise_percent"]).to include("Raise percent is not a number")
    expect(fields["promotion_extra_percent"].first).to match(/isn't allowed for rating 7/)
    expect(RaiseRule.count).to eq(0)
  end

  it "refuses rules for a raised cycle" do
    raised = create(:review_cycle, :raised)

    post "/api/review_cycles/#{raised.id}/raise_rules",
         params: { country_id: india.id, department_id: engineering.id, rating_level_id: nine.id, raise_percent: 14, promotion_extra_percent: 5 },
         as: :json

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"]).to include("FY 2025–26 is already raised: its rules can't change")
  end

  it "lists what the form picks from, and how many people were rated in each group" do
    title = create(:job_title)
    2.times do
      person = create(:employee, :with_salary, country: india, job_title: title)
      create(:performance_review, review_cycle: cycle, employee: person, rating_level: nine)
    end

    get path

    body = response.parsed_body
    expect(body["review_cycle"]).to include("name" => "FY 2026–27", "status" => "draft")
    expect(body["rating_levels"].map { |l| [ l["score"], l["promotion_allowed"] ] }).to include([ 9, true ])
    expect(body["rated"]).to eq([ { "country_id" => india.id, "department_id" => title.department_id,
                                    "rating_level_id" => nine.id, "people" => 2 } ])
  end

  it "answers 404 for a cycle that doesn't exist" do
    get "/api/review_cycles/999/raise_rules"

    expect(response).to have_http_status(:not_found)
  end
end

RSpec.describe "Review cycles", type: :request do
  it "lists cycles newest first, with people rated and rules in force" do
    old = create(:review_cycle, :raised)
    current = create(:review_cycle)
    create(:performance_review, review_cycle: current)
    create(:raise_rule, review_cycle: current)

    get "/api/review_cycles"

    expect(response.parsed_body["review_cycles"].map { |c| c.values_at("name", "status", "reviews", "rules") }).to eq(
      [ [ current.name, "draft", 1, 1 ], [ old.name, "raised", 0, 0 ] ]
    )
  end
end
