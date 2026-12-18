require "rails_helper"

RSpec.describe "Employees API", type: :request do
  describe "GET /api/employees" do
    it "lists employees with their code, country and currency" do
      employee = create(:employee, full_name: "Ananya Rao")

      get "/api/employees"

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body["employees"]).to contain_exactly(
        a_hash_including(
          "id" => employee.id,
          "code" => employee.code,
          "country_code" => "IN",
          "full_name" => "Ananya Rao",
          "country_name" => "India",
          "currency" => "INR",
          "status" => "active"
        )
      )
    end

    it "returns one page at a time with the total count" do
      create_list(:employee, 3)

      get "/api/employees", params: { page: 2, per_page: 2 }

      body = response.parsed_body
      expect(body["employees"].size).to eq(1)
      expect(body["meta"]).to eq("total" => 3, "page" => 2, "per_page" => 2)
    end

    it "keeps page size within limits" do
      get "/api/employees", params: { page: 0, per_page: 5000 }

      expect(response.parsed_body["meta"]).to include("page" => 1, "per_page" => 100)
    end

    it "returns an empty page past the end" do
      create(:employee)

      get "/api/employees", params: { page: 9 }

      expect(response.parsed_body["employees"]).to eq([])
      expect(response.parsed_body["meta"]["total"]).to eq(1)
    end
  end
end
