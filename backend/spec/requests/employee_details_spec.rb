require "rails_helper"

RSpec.describe "Employee details API", type: :request do
  let(:engineer) { create(:job_title, title: "Software Engineer", level: 1) }
  let(:senior) { create(:job_title, title: "Senior Software Engineer", level: 2, department: engineer.department) }
  let(:employee) do
    create(:employee, :with_salary, full_name: "Ananya Rao", joined_on: Date.new(2022, 4, 1),
                                    job_title: engineer, annual_salary: 1_200_000)
  end

  let(:sara) { create(:user, name: "Sara Lim", email: "sara.lim@acme.example", role: "Payroll Officer") }

  before do
    promotion = SalaryChange.new(employee:, job_title: senior, annual_salary: 1_500_000,
                                 added_on: Date.new(2023, 4, 1), reason: "promotion", recorded_by: sara)
    promotion.today = Date.new(2023, 4, 18)
    expect(promotion.save).to be(true)
  end

  it "returns the person and their whole pay history, oldest first" do
    get "/api/employees/#{employee.id}"

    body = response.parsed_body
    expect(response).to have_http_status(:ok)
    expect(body["employee"]).to include("code" => employee.code, "job_title" => "Senior Software Engineer", "annual_salary" => 1_500_000)
    expect(body["salary_history"].map { |l| [ l["reason"], l["job_title"], l["annual_salary"], l["is_current"] ] }).to eq(
      [ [ "joining", "Software Engineer", 1_200_000, false ], [ "promotion", "Senior Software Engineer", 1_500_000, true ] ]
    )
    expect(body["salary_history"].first).to include("added_on" => "2022-04-01", "currency" => "INR")
    expect(body["salary_history"].first.keys).not_to include("edited_on", "edited_by")
    expect(body.keys).not_to include("exit", "exit_history")
  end

  it "can't be changed here: name, email and exits come from the Joining and Leaving system" do
    patch "/api/employees/#{employee.id}", params: { full_name: "Someone Else" }

    expect(response).to have_http_status(:not_found)
    expect(employee.reload.full_name).not_to eq("Someone Else")
  end

  it "lists the person's rating in each review cycle, newest first" do
    old = create(:review_cycle, :raised)
    current = create(:review_cycle)
    create(:performance_review, employee:, review_cycle: old, rating_level: create(:rating_level, score: 8, label: "Met all expectations"),
                                promoted: true, rated_on: Date.new(2026, 3, 15))
    create(:performance_review, employee:, review_cycle: current)

    get "/api/employees/#{employee.id}"

    expect(response.parsed_body["performance_reviews"]).to eq([
      { "review_cycle" => "FY 2026–27", "score" => 9, "out_of" => 10, "label" => "Beyond expectations", "promoted" => false, "rated_on" => "2027-03-15" },
      { "review_cycle" => "FY 2025–26", "score" => 8, "out_of" => 10, "label" => "Met all expectations", "promoted" => true, "rated_on" => "2026-03-15" }
    ])
  end

  it "gives each line's variable pay and RSUs, empty when none" do
    cycle = create(:review_cycle, :raised)
    create(:salary_history, employee:, job_title: senior, annual_salary: 1_650_000, added_on: Date.new(2024, 4, 1),
                            reason: "annual_raise", review_cycle: cycle, variable_pay_amount: 180_000,
                            rsu_amount: 90_000.5)

    get "/api/employees/#{employee.id}"

    expect(response.parsed_body["salary_history"].map { |l| [ l["annual_salary"], l["variable_pay_amount"], l["rsu_amount"] ] }).to eq(
      [ [ 1_200_000, nil, nil ], [ 1_500_000, nil, nil ], [ 1_650_000, 180_000, 90_000.5 ] ]
    )
  end

  it "names who recorded each line" do
    get "/api/employees/#{employee.id}"

    joining, promotion = response.parsed_body["salary_history"]
    expect(joining).to include("recorded_by" => "Meera Iyer")
    expect(promotion).to include("recorded_by" => "Sara Lim")
  end

  it "says plainly when there is no such employee" do
    get "/api/employees/999999"

    expect(response).to have_http_status(:not_found)
    expect(response.parsed_body["error"]).to eq("No employee with id 999999")
  end
end
