require "rails_helper"

RSpec.describe "Employees API", type: :request do
  describe "GET /api/employees" do
    it "lists employees with their code, country, job and current salary" do
      lead = create(:job_title, title: "Lead Engineer", level: 3)
      employee = create(:employee, :with_salary, full_name: "Ananya Rao", job_title: lead, annual_salary: 2_160_000)

      get "/api/employees"

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body["employees"]).to contain_exactly(
        a_hash_including(
          "id" => employee.id,
          "code" => employee.code,
          "country_code" => "IN",
          "full_name" => "Ananya Rao",
          "country_name" => "India",
          "status" => "active",
          "job_title" => "Lead Engineer",
          "department" => "Engineering",
          "annual_salary" => 2_160_000,
          "currency" => "INR"
        )
      )
    end

    it "shows pay recorded ahead of its date under today's pay, which stays as it is" do
      lead = create(:job_title, title: "Lead Engineer", level: 3)
      employee = create(:employee, :with_salary, job_title: lead, annual_salary: 2_160_000)
      other = create(:employee, :with_salary, job_title: lead, annual_salary: 1_000_000)
      starts = Date.current.next_month.beginning_of_month
      create(:salary_history, employee:, job_title: lead, annual_salary: 2_400_000, added_on: starts, reason: "annual_raise")

      get "/api/employees"

      by_id = response.parsed_body["employees"].index_by { |e| e["id"] }
      expect(by_id[employee.id]).to include("annual_salary" => 2_160_000,
                                            "upcoming_salary" => { "annual_salary" => 2_400_000, "added_on" => starts.iso8601,
                                                                    "reason" => "annual_raise" })
      expect(by_id[other.id]).to include("upcoming_salary" => nil)
    end

    it "returns one page at a time with the total count" do
      create_list(:employee, 3, :with_salary)

      get "/api/employees", params: { page: 2, per_page: 2 }

      body = response.parsed_body
      expect(body["employees"].size).to eq(1)
      expect(body["meta"]).to eq("total" => 3, "page" => 2, "per_page" => 2)
    end

    it "keeps page size within limits" do
      get "/api/employees", params: { page: 0, per_page: 5000 }

      expect(response.parsed_body["meta"]).to include("page" => 1, "per_page" => 100)
    end

    it "passes search and filters through" do
      create(:employee, :with_salary, full_name: "Ananya Rao")
      create(:employee, :with_salary, full_name: "Rohan Mehta")

      get "/api/employees", params: { q: "ananya", country: "IN" }

      expect(response.parsed_body["employees"].map { |e| e["full_name"] }).to eq([ "Ananya Rao" ])
    end

    it "ignores values in an unexpected shape instead of failing" do
      create(:employee, :with_salary)

      get "/api/employees", params: { country: { a: "IN" }, department: { x: "1" }, q: { x: "1" },
                                      page: [ "2" ], per_page: { x: "5" } }

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body["meta"]).to include("total" => 1, "page" => 1, "per_page" => 50)
    end

    it "answers for a page number too big to exist" do
      get "/api/employees", params: { page: "9" * 30 }

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body["employees"]).to eq([])
    end

    it "returns an empty page past the end" do
      create(:employee, :with_salary)

      get "/api/employees", params: { page: 9 }

      expect(response.parsed_body["employees"]).to eq([])
      expect(response.parsed_body["meta"]["total"]).to eq(1)
    end
  end

  it "gives figures for everyone the filters find" do
    get "/api/employees/stats", params: { country: "XX" }

    expect(response).to have_http_status(:ok)
    expect(response.parsed_body).to include("people" => 0, "by_country" => [], "by_department" => [])
  end
end
