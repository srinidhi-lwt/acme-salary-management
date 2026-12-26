require "rails_helper"

RSpec.describe "Pay insights and downloads", type: :request do
  let!(:asha) { create(:employee, :with_salary, full_name: "Asha Rao", annual_salary: 1_000_000) }

  def rows = response.body.force_encoding("UTF-8").delete_prefix(Spreadsheet::BOM).split("\r\n")

  it "gives one country's pay figures" do
    get "/api/pay_insights", params: { country: "IN" }

    expect(response).to have_http_status(:ok)
    expect(response.parsed_body).to include("country" => { "code" => "IN", "name" => "India", "currency" => "INR" })
    expect(response.parsed_body["totals"]).to eq("employees" => 1, "lowest" => 1_000_000, "highest" => 1_000_000)
    expect(response.parsed_body.keys).to include("by_job", "by_department", "by_years")
  end

  it "says plainly when there is no such country" do
    [ {}, { country: "XX" }, { country: [ "IN" ] } ].each do |params|
      get("/api/pay_insights", params:)
      expect(response).to have_http_status(:not_found)
    end
  end

  it "gives the overview: active employees by month, and pay by country" do
    get "/api/overview"

    expect(response.parsed_body["months"].last).to include("on" => Date.current.iso8601, "active" => 1)
    expect(response.parsed_body["countries"]).to eq(
      [ { "code" => "IN", "name" => "India", "currency" => "INR", "employees" => 1, "average" => 1_000_000, "total" => 1_000_000,
          "variable_pay" => 0, "rsus_held" => 0 } ]
    )
  end

  it "downloads pay by job in every country, each in its own currency" do
    create(:employee, :with_salary, annual_salary: 150_000, country: create(:country, code: "US", name: "United States", currency: "USD"))

    get "/api/overview/export"

    expect(response.headers["Content-Disposition"]).to include("pay-by-job-#{Date.current.iso8601}.csv")
    expect(rows).to eq([ "Country,Department,Job,Employees,Currency,Average pay,Lowest pay,Highest pay",
                         "India,Engineering,Software Engineer,1,INR,1000000,1000000,1000000",
                         "United States,Engineering,Software Engineer,1,USD,150000,150000,150000" ])
  end

  it "downloads the people the list's filters find, not only one page" do
    create(:employee, :with_salary, full_name: "Bea Lee", country: create(:country, code: "US", name: "United States", currency: "USD"))

    get "/api/employees/export", params: { country: "IN", per_page: "1" }

    expect(response.media_type).to eq("text/csv")
    expect(rows.size).to eq(2)
    expect(rows.last).to eq("#{asha.code},Asha Rao,#{asha.email},Active,India,Engineering,Software Engineer,Full-time,2022-04-01,,INR,1000000")
  end

  it "lists and downloads pay changes, with the same filters" do
    create(:salary_history, employee: asha, job_title: asha.current_salary.job_title, annual_salary: 1_100_000, added_on: Date.new(2023, 4, 1),
                            reason: "annual_raise")

    get "/api/pay_changes", params: { reason: "annual_raise" }
    expect(response.parsed_body["changes"].map { |c| c["percent"] }).to eq([ 10.0 ])

    get "/api/pay_changes/export", params: { reason: "annual_raise" }
    expect(rows.last).to start_with("#{asha.code},Asha Rao,India,Engineering,Annual raise,2023-04-01,Software Engineer,Software Engineer,INR,1000000,1100000,10,")
    get "/api/pay_changes/export", params: { reason: "promotion" }
    expect(rows.size).to eq(1)
  end
end
