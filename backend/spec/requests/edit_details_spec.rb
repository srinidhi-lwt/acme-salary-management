require "rails_helper"

RSpec.describe "Edit details API", type: :request do
  let(:employee) { create(:employee, :with_salary, full_name: "Ben Harris", email: "ben.harris@acme.example") }

  it "saves the new name and email and returns the person" do
    patch "/api/employees/#{employee.id}", params: { full_name: "Benjamin Harris", email: "benjamin.harris@acme.example" }, as: :json

    expect(response).to have_http_status(:ok)
    expect(response.parsed_body["employee"]).to include("full_name" => "Benjamin Harris", "email" => "benjamin.harris@acme.example")
  end

  it "changes nothing but the name and email" do
    other = create(:country, code: "US", name: "United States", currency: "USD")

    patch "/api/employees/#{employee.id}",
          params: { full_name: "Ben Harris", email: "ben.harris@acme.example", country_id: other.id, employment_type: "contractor",
                    joined_on: "2000-01-01" }, as: :json

    expect(response).to have_http_status(:ok)
    expect(employee.reload).to have_attributes(country_id: employee.country_id, employment_type: "full_time", joined_on: employee.joined_on)
  end

  it "returns each problem under its field" do
    create(:employee, email: "aarav.agarwal@acme.example")

    patch "/api/employees/#{employee.id}", params: { full_name: "", email: "aarav.agarwal@acme.example" }, as: :json

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["field_errors"]).to eq(
      "full_name" => [ "Full name can't be blank" ], "email" => [ "Email is already used by another employee" ]
    )
  end

  it "says plainly when there is no such employee" do
    patch "/api/employees/999999", params: { full_name: "X", email: "x@acme.example" }, as: :json

    expect(response).to have_http_status(:not_found)
  end
end
