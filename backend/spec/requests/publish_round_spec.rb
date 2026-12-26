require "rails_helper"

RSpec.describe "Publish a raise round", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  before do
    ReferenceData.load!
    SampleData::Generator.new(count: 20, as_of: Date.new(2026, 12, 23), random: Random.new(42), people: PlayPeople::LIST).write!
    RaiseRuleSet.new(review_cycle: cycle, user: User.first, default: SampleData.past_default,
                     exceptions: [ no_raise, *SampleData.past_overrides ]).save
  end

  # Rated 6 in the United States: Jacob Miller.
  let(:no_raise) do
    { rating_level_ids: [ RatingLevel.find_by!(score: 6).id ], country_ids: [ Country.find_by!(code: "US").id ], department_ids: [], raise_percent: 0 }
  end

  let(:cycle) { ReviewCycle.find_by!(status: "draft") }

  let(:india) { Country.find_by!(code: "IN") }
  let(:engineering) { Department.find_by!(name: "Engineering") }

  def review(params = {})
    get "/api/review_cycles/#{cycle.id}/publication", params: params
    response.parsed_body
  end

  it "opens on the biggest country and its first department, A to Z, without saving anything" do
    body = nil
    expect { body = review }.not_to change(SalaryHistory, :count)

    expect(body["countries"].map { |c| [ c["name"], c["people"] ] }).to eq([ [ "India", 9 ], [ "United States", 5 ] ])
    expect(body["departments"].map { |d| d["name"] }).to eq(%w[Design Engineering Product Sales])
    expect(body["departments"].sum { |d| d["people"] }).to eq(9)
    expect(body).to include("country_id" => india.id, "department_id" => Department.find_by!(name: "Design").id,
                            "problems" => [], "all_people" => 14, "all_promotions" => 4)
    expect(body["lines"].map { |l| l["department"] }.uniq).to eq([ "Design" ])
  end

  it "shows one country and department: who gets what, title before and after, RSUs held before and granted now" do
    body = review(country_id: india.id, department_id: engineering.id)

    expect(body["lines"].map { |l| l["full_name"] }).to eq([ "Aarav Sharma", "Arjun Das", "Sneha Reddy" ])
    expect(body).to include("all_people" => 14, "people" => 3, "promotions" => 1, "unchanged" => 0)
    expect(body["by_currency"].map { |c| [ c["currency"], c["people"] ] }).to eq([ [ "INR", 3 ] ])

    arjun = body["lines"].find { |l| l["full_name"] == "Arjun Das" }
    expect(arjun).to include("score" => 10, "half" => true, "percent" => 11.5, "promoted" => true,
                             "title_before" => "Software Engineer", "job_title" => "Senior Software Engineer")
    expect(arjun).to include("rsu" => 100_000.0, "variable_pay" => 250_000.0) # half of India's ₹2,00,000 and ₹5,00,000

    # RSUs are carried forward: held before = every earlier grant added up.
    sneha = body["lines"].find { |l| l["full_name"] == "Sneha Reddy" }
    grants = SalaryHistory.where(employee: Employee.find_by!(full_name: "Sneha Reddy")).where.not(rsu_amount: nil).sum(:rsu_amount)
    expect(sneha["rsu_held"]).to eq(grants.positive? ? grants.to_f : nil)
    expect(body["by_currency"].first["rsu_held"]).to eq(body["lines"].sum { |l| l["rsu_held"].to_f }.round(2))

    us = review(country_id: Country.find_by!(code: "US").id, department_id: Department.find_by!(name: "Sales").id)
    expect(us).to include("people" => 1, "unchanged" => 1) # Olivia Brown; Jacob Miller's raise is 0%, so no line
  end

  it "pages the lines, 50 at a time" do
    stub_const("Api::ReviewCyclesController::PAGE_SIZE", 2)

    first = review(country_id: india.id, department_id: engineering.id)
    second = review(country_id: india.id, department_id: engineering.id, page: 2)

    expect(first.slice("page", "per_page", "people")).to eq("page" => 1, "per_page" => 2, "people" => 3)
    expect(first["lines"].map { |l| l["full_name"] }).to eq([ "Aarav Sharma", "Arjun Das" ])
    expect(second["lines"].map { |l| l["full_name"] }).to eq([ "Sneha Reddy" ])
  end

  it "falls back to the first department when the one asked for isn't in that country" do
    product = Department.find_by!(name: "Product")
    body = review(country_id: Country.find_by!(code: "US").id, department_id: 9_999)

    expect(body["department_id"]).to eq(body["departments"].first["id"])
    expect(body["departments"].map { |d| d["id"] }).to include(product.id)
  end

  it "gives someone with no rating the rating 6 rule, not promoted" do
    ravi = create(:employee, :with_salary, full_name: "Ravi Kumar", country: Country.find_by!(code: "IN"),
                                           joined_on: Date.new(2020, 1, 1), job_title: JobTitle.order(:id).first)
    base = ravi.salary_histories.last

    body = review(country_id: india.id, department_id: ravi.salary_histories.last.job_title.department_id)

    line = body["lines"].find { |l| l["full_name"] == "Ravi Kumar" }
    six = SampleData.past_default.find { |d| d[:rating_level_id] == RatingLevel.find_by!(score: 6).id }
    expect(line).to include("score" => 6, "rated" => false, "promoted" => false, "percent" => six[:raise_percent].to_f)
    expect(line["salary_after"]).to eq((base.annual_salary * (100 + six[:raise_percent]) / 100).round(2).to_f)
    expect(body).to include("not_rated" => 1, "all_people" => 15)
  end

  it "publishes: adds the lines and marks the cycle raised; a second try is refused" do
    expect { post "/api/review_cycles/#{cycle.id}/publish" }.to change(SalaryHistory, :count).by(14)
    expect(response).to have_http_status(:created)
    expect(response.parsed_body["review_cycle"]).to include("status" => "raised")

    post "/api/review_cycles/#{cycle.id}/publish"
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"]).to eq([ "FY 2026–27 is already published" ])
  end

  it "says who is set aside and why, and how many months early it is" do
    aarav = Employee.find_by!(full_name: "Aarav Sharma")
    create(:salary_history, employee: aarav, job_title: aarav.current_salary.job_title, annual_salary: 2_000_000,
                            added_on: cycle.raise_effective_on, reason: "annual_raise")

    travel_to(Time.zone.local(2026, 12, 25, 10)) do
      expect(review).to include("months_early" => 3, "all_people" => 13, "problems" => [], "set_aside" => [
        { "employee_id" => aarav.id, "full_name" => "Aarav Sharma", "reason" => "Already has pay from 1 Apr 2027" }
      ])
    end
    travel_to(Time.zone.local(2027, 3, 2, 10)) { expect(review["months_early"]).to eq(0) }

    post "/api/review_cycles/#{cycle.id}/publish"
    expect(response.parsed_body).to include("published" => 13, "set_aside" => 1)
  end

  it "says nothing was saved when publishing fails part way" do
    allow(SalaryHistory).to receive(:insert_all!).and_raise(ActiveRecord::StatementInvalid, "disk I/O error")

    expect { post "/api/review_cycles/#{cycle.id}/publish" }.not_to change(SalaryHistory, :count)
    expect(response).to have_http_status(:internal_server_error)
    expect(response.parsed_body["errors"]).to eq(
      [ "Publishing stopped part way, so nothing was saved and FY 2026–27 is still a draft. Please try again." ]
    )
    expect(cycle.reload.status).to eq("draft")
  end

  it "shows a published cycle's pay changes from the saved lines: the same as the review before publishing" do
    pairs = [ {}, { country_id: india.id, department_id: engineering.id }, { country_id: india.id, department_id: engineering.id, page: 2 } ]
    reviewed = pairs.map { |params| review(params) }
    expect(reviewed.first["published"]).to be_nil

    post "/api/review_cycles/#{cycle.id}/publish"
    cycle.update_column(:updated_at, 1.day.from_now) # rules move on; the saved lines don't

    published = pairs.map { |params| review(params) }
    aside = %w[published months_early] # who published it, and how early it would be
    expect(published.map { |body| body.except(*aside) }).to eq(reviewed.map { |body| body.except(*aside) })
    expect(published.first["published"]).to include("by" => User.first.name)
    expect(Time.zone.parse(published.first.dig("published", "at"))).to be_within(1.minute).of(Time.current)
  end

  it "keeps a published cycle's pay changes as saved, even if its rules could change" do
    post "/api/review_cycles/#{cycle.id}/publish"
    kavya = SalaryHistory.find_by!(review_cycle: cycle, employee: Employee.find_by!(full_name: "Kavya Iyer"))
    RaiseRule.without_guard { RaiseRule.where(review_cycle: cycle).delete_all }

    body = review(country_id: india.id, department_id: Department.find_by!(name: "Product").id)
    line = body["lines"].find { |l| l["full_name"] == "Kavya Iyer" }
    expect(line).to include("salary_after" => kavya.annual_salary.to_f, "promoted" => true, "score" => 10,
                            "title_before" => "Product Manager", "job_title" => "Senior Product Manager")
    expect(body["problems"]).to eq([])
  end
end
