require "rails_helper"

RSpec.describe "Record pay change API", type: :request do
  let!(:meera) { create(:user, name: "Meera Iyer", email: "meera.iyer@acme.example", role: "HR Manager") }
  let(:operations) { create(:department, name: "Operations") }
  let(:associate) { create(:job_title, title: "Operations Associate", department: operations, level: 1) }
  let(:manager) { create(:job_title, title: "Operations Manager", department: operations, level: 2) }
  let(:head) { create(:job_title, title: "Operations Head", department: operations, level: 3) }
  let(:joined) { Date.current.beginning_of_month << 3 }
  let(:employee) { create(:employee, joined_on: joined) }
  let(:this_month) { Date.current.beginning_of_month }

  before do
    associate && head # all three Operations titles exist
    create(:salary_history, employee:, job_title: manager, annual_salary: 940_000, added_on: joined, recorded_by: meera)
  end

  def record(**body) = post("/api/employees/#{employee.id}/salary_changes", params: body, as: :json)

  it "adds a promotion line from the 1st of the month, recorded by the signed-in HR user" do
    record(reason: "promotion", added_on: this_month.iso8601, annual_salary: 1_100_000, job_title_id: head.id)

    expect(response).to have_http_status(:created)
    expect(response.parsed_body["employee"]).to include("annual_salary" => 1_100_000, "job_title" => "Operations Head")
    expect(employee.salary_histories.last).to have_attributes(reason: "promotion", added_on: this_month, recorded_by: meera)
  end

  it "says a date is missing when it makes no sense, instead of failing" do
    [ "32/13/2026", "2026-13-32", "", [ "2026-12-01" ] ].each do |nonsense|
      record(reason: "annual_raise", added_on: nonsense, annual_salary: 1_000_000)

      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body["field_errors"]).to include("added_on" => [ "Added on can't be blank" ])
    end
  end

  it "returns each problem under its field" do
    record(reason: "annual_raise", added_on: (this_month + 3).iso8601, annual_salary: 2_000_000)

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["field_errors"]).to include(
      "added_on" => [ "Added on must be the 1st of a month" ],
      "annual_salary" => [ "Annual salary can be at most 30% more than the current salary: up to INR 1,222,000" ]
    )
    expect(employee.salary_histories.count).to eq(1)
  end

  it "tells the form what it can offer: reasons, months, and titles in the same department" do
    get "/api/employees/#{employee.id}"

    options = response.parsed_body["pay_change"]
    expect(options).to include("reasons" => %w[annual_raise promotion correction], "max_change_percent" => 30,
                               "current_job_title_id" => manager.id)
    expect(options["months"].first).to eq(this_month.months_since(3).iso8601)
    expect(options["months"].last).to eq(this_month.months_ago(2).iso8601)
    expect(options["highest_by_month"]).to include(this_month.iso8601 => 1_222_000)
    expect(options["base"]).to include("annual_salary" => 940_000, "job_title" => "Operations Manager", "upcoming" => false)
    expect(options["promotion_titles"]).to eq([ { "id" => head.id, "title" => "Operations Head" } ])
    expect(options["correction_titles"].map { |t| t["title"] }).to eq([ "Operations Associate", "Operations Manager", "Operations Head" ])
  end

  it "offers only a correction once a last working day is known" do
    employee.update_columns(last_working_day: Date.current + 30)

    get "/api/employees/#{employee.id}"

    expect(response.parsed_body["pay_change"]["reasons"]).to eq(%w[correction])
  end

  it "shows a change ahead of its month as upcoming; today's salary stays as it is" do
    record(reason: "annual_raise", added_on: this_month.next_month.iso8601, annual_salary: 1_000_000)
    expect(response).to have_http_status(:created)
    expect(response.parsed_body["employee"]).to include("annual_salary" => 940_000)

    get "/api/employees/#{employee.id}"

    lines = response.parsed_body["salary_history"].map { |l| l.slice("annual_salary", "is_current", "upcoming", "recorded_on") }
    expect(lines).to eq([
      { "annual_salary" => 940_000, "is_current" => true, "upcoming" => false, "recorded_on" => Date.current.iso8601 },
      { "annual_salary" => 1_000_000, "is_current" => false, "upcoming" => true, "recorded_on" => Date.current.iso8601 }
    ])
    expect(response.parsed_body["pay_change"]).to include("reasons" => %w[correction], "months" => [ this_month.next_month.iso8601 ])
    expect(response.parsed_body["pay_change"]["base"]).to include("annual_salary" => 1_000_000, "upcoming" => true)
  end

  it "says plainly when there is no such employee" do
    post "/api/employees/999999/salary_changes", params: { reason: "annual_raise" }, as: :json

    expect(response).to have_http_status(:not_found)
  end
end
