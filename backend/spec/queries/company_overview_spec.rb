require "rails_helper"

RSpec.describe CompanyOverview do
  let(:today) { Date.new(2026, 12, 26) }
  let(:overview) { described_class.new(today:) }

  def person(joined: Date.new(2020, 1, 1), left: nil, **rest)
    create(:employee, :with_salary, joined_on: joined, last_working_day: left, **rest)
  end

  describe "active employees by month" do
    it "covers the end of the last 12 months, then today" do
      expect(overview.months.map { |m| m[:on] }.values_at(0, 1, 2, -2, -1)).to eq(
        [ Date.new(2025, 12, 31), Date.new(2026, 1, 31), Date.new(2026, 2, 28), Date.new(2026, 11, 30), today ]
      )
      expect(overview.months.size).to eq(13)
    end

    it "counts someone from their joining date up to and including their last working day" do
      person
      person(joined: Date.new(2026, 3, 31), left: Date.new(2026, 5, 31)) # here on both days
      person(joined: Date.new(2026, 4, 1), left: Date.new(2026, 5, 30))
      person(left: today)                                                # on notice: still here
      person(joined: today + 1)                                          # not here yet

      by_month = overview.months.drop(1).to_h { |m| [ m[:on].strftime("%b"), m.values_at(:active, :joined, :left) ] }
      expect(by_month).to include("Feb" => [ 2, 0, 0 ], "Mar" => [ 3, 1, 0 ], "Apr" => [ 4, 1, 0 ], "May" => [ 3, 0, 1 ], "Jun" => [ 2, 0, 1 ], "Dec" => [ 2, 0, 0 ])
    end

    it "always adds up: the month before, plus joined, less left" do
      40.times { |i| person(joined: Date.new(2025, 11, 1) + (i * 9), left: i.odd? ? Date.new(2026, 1, 15) + (i * 9) : nil) }

      overview.months.each_cons(2) { |before, month| expect(month[:active]).to eq(before[:active] + month[:joined] - month[:left]) }
      expect(overview.months.last[:active]).to eq(Employee.active(today).count)
    end

    it "starts with a month that is only there to compare with" do
      expect(overview.months.first).to eq(on: Date.new(2025, 12, 31), active: 0, joined: nil, left: nil)
    end
  end

  describe "countries" do
    let(:cycle) { create(:review_cycle, :raised) }

    def raise_pay(employee, on:, cycle:, variable: nil, rsu: nil)
      create(:salary_history, employee:, job_title: employee.current_salary.job_title, annual_salary: 1_400_000, added_on: on, reason: "annual_raise",
                              review_cycle: cycle, variable_pay_amount: variable, rsu_amount: rsu)
    end

    it "gives each country's employees and pay in its own currency, the biggest first" do
      person(country: create(:country, code: "US", name: "United States", currency: "USD"), annual_salary: 100_000)
      person(annual_salary: 1_000_000)
      person(annual_salary: 2_000_000)
      person(annual_salary: 9_000_000, left: today - 1)

      expect(overview.countries.map { |c| c.values_at(:code, :employees, :average, :total) }).to eq(
        [ [ "IN", 2, 1_500_000, 3_000_000 ], [ "US", 1, 100_000, 100_000 ] ]
      )
    end

    it "adds up the latest year's variable pay, and every RSU today's employees hold" do
      older = create(:review_cycle, name: "FY 2024–25", starts_on: Date.new(2024, 4, 1), ends_on: Date.new(2025, 3, 31),
                                    raise_effective_on: Date.new(2025, 4, 1), status: "raised")
      upcoming = create(:review_cycle, status: "raised")
      asha = person
      raise_pay(asha, on: Date.new(2025, 4, 1), cycle: older, variable: 100_000, rsu: 10_000)
      raise_pay(asha, on: Date.new(2026, 4, 1), cycle:, variable: 200_000, rsu: 20_000)
      raise_pay(asha, on: Date.new(2027, 4, 1), cycle: upcoming, variable: 900_000, rsu: 90_000) # not yet
      gone = person(left: Date.new(2026, 6, 30))
      raise_pay(gone, on: Date.new(2026, 4, 1), cycle:, variable: 50_000, rsu: 5_000)

      expect(overview.variable_pay_year).to eq(2026)
      expect(overview.countries.first).to include(variable_pay: 250_000, rsus_held: 30_000)
    end

    it "says zero, not nothing, when no one has any" do
      person
      expect(overview.countries.first).to include(variable_pay: 0, rsus_held: 0)
      expect(overview.variable_pay_year).to eq(2026)
    end
  end
end
