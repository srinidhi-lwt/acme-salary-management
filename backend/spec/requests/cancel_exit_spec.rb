require "rails_helper"

RSpec.describe "Cancel exit API", type: :request do
  let!(:meera) { create(:user, name: "Meera Iyer", email: "meera.iyer@acme.example", role: "HR Manager") }
  let(:employee) { create(:employee, :with_salary, full_name: "Ben Harris") }

  it "cancels the exit of someone on notice, as the signed-in HR user" do
    create(:exit_event, employee:, last_working_day: Date.current + 30, recorded_on: Date.current)

    post "/api/employees/#{employee.id}/exit/cancellation", params: { note: "Resignation withdrawn" }, as: :json

    expect(response).to have_http_status(:created)
    expect(response.parsed_body["employee"]).to include("status" => "active", "exited_on" => nil)
    expect(employee.exit_events.last).to have_attributes(kind: "cancelled", recorded_by: meera, note: "Resignation withdrawn")
  end

  it "shows the whole exit history on the details page, oldest first" do
    exit = create(:exit_event, employee:, last_working_day: Date.current + 30, recorded_on: Date.current - 1, note: "Resigned")
    post "/api/employees/#{employee.id}/exit/cancellation", params: { note: "Resignation withdrawn" }, as: :json

    get "/api/employees/#{employee.id}"

    body = response.parsed_body
    expect(body["exit"]).to be_nil
    expect(body["exit_history"].map { |e| e.values_at("kind", "cancels_id", "note", "recorded_by") }).to eq(
      [ [ "recorded", nil, "Resigned", exit.recorded_by.name ], [ "cancelled", exit.id, "Resignation withdrawn", "Meera Iyer" ] ]
    )
  end

  it "explains why it can't, once the person has left" do
    create(:exit_event, employee:, last_working_day: Date.current - 1, recorded_on: Date.current - 30)

    post "/api/employees/#{employee.id}/exit/cancellation", as: :json

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"].first).to match(/has already left/)
  end

  it "says plainly when there is no such employee" do
    post "/api/employees/999999/exit/cancellation", as: :json

    expect(response).to have_http_status(:not_found)
  end
end
