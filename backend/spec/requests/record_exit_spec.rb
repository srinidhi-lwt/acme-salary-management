require "rails_helper"

RSpec.describe "Record exit API", type: :request do
  let!(:meera) { create(:user, name: "Meera Iyer", email: "meera.iyer@acme.example", role: "HR Manager") }
  let(:employee) { create(:employee, :with_salary, full_name: "Ben Harris") }
  let(:last_day) { Date.current + 60 }

  it "records the exit as the signed-in HR user and returns the person, now on notice" do
    post "/api/employees/#{employee.id}/exit", params: { last_working_day: last_day.iso8601, note: "Moving abroad" }, as: :json

    expect(response).to have_http_status(:created)
    expect(response.parsed_body["employee"]).to include("exited_on" => last_day.iso8601, "status" => "on_notice")
    expect(employee.exit_events.sole).to have_attributes(recorded_by: meera, recorded_on: Date.current, note: "Moving abroad")
  end

  it "shows the exit on the details page data" do
    post "/api/employees/#{employee.id}/exit", params: { last_working_day: Date.current.iso8601, immediate: true, note: "Contract ended" }, as: :json

    get "/api/employees/#{employee.id}"
    expect(response.parsed_body["exit"]).to eq(
      "last_working_day" => Date.current.iso8601, "let_go" => true, "recorded_by" => "Meera Iyer",
      "recorded_on" => Date.current.iso8601, "note" => "Contract ended"
    )
    expect(response.parsed_body["employee"]["status"]).to eq("on_notice") # still working today
  end

  it "explains what is wrong, and saves nothing" do
    post "/api/employees/#{employee.id}/exit", params: { last_working_day: (Date.current + 61).iso8601, note: "Resigned" }, as: :json

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"].first).to start_with("Last working day must be between")
    expect(employee.reload.exited_on).to be_nil
  end

  it "treats a malformed date or an unexpected shape as missing" do
    post "/api/employees/#{employee.id}/exit", params: { last_working_day: { x: 1 } }, as: :json

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"]).to include("Last working day can't be blank")
  end

  it "says plainly when there is no such employee" do
    post "/api/employees/999999/exit", params: { last_working_day: last_day.iso8601 }, as: :json

    expect(response).to have_http_status(:not_found)
  end
end
