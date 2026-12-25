require "rails_helper"

RSpec.describe PayInsights do
  let(:today) { Date.new(2026, 12, 25) }
  let(:india) { create(:country) }
  let(:engineer) { create(:job_title) }
  let(:lead) { create(:job_title, title: "Lead Engineer", level: 3) }
  let(:sales) { create(:job_title, title: "Sales Executive", department: create(:department, name: "Sales")) }
  let(:insights) { described_class.new(india, today:) }

  def person(salary, title: engineer, joined: Date.new(2024, 1, 10), country: india, **rest)
    create(:employee, country:, joined_on: joined, **rest).tap do |employee|
      create(:salary_history, employee:, job_title: title, annual_salary: salary, added_on: joined)
    end
  end

  it "gives the country's total, middle, average, lowest and highest pay, for people working there today" do
    person(1_000_000)
    person(1_200_000, employment_type: "contractor")
    person(2_000_000.5, title: lead, last_working_day: today) # on notice: still here
    person(9_000_000, last_working_day: today - 1)            # left yesterday
    person(150_000, country: create(:country, code: "US", name: "United States", currency: "USD"))

    expect(insights.totals).to eq(people: 3, total: 4_200_000.5, median: 1_200_000, average: 1_400_000, lowest: 1_000_000, highest: 2_000_000.5)
  end

  it "takes the middle of two when there is no one in the middle" do
    person(1_000_000)
    person(2_000_000)

    expect(insights.totals[:median]).to eq(1_500_000)
  end

  it "gives each job's people and pay, in promotion order within its department" do
    person(3_000_000, title: lead)
    person(1_000_000)
    person(1_100_000)
    person(1_800_000)
    person(800_000, title: sales)

    rows = insights.by_job
    expect(rows.map { |r| r[:title] }).to eq([ "Software Engineer", "Lead Engineer", "Sales Executive" ])
    expect(rows.first).to include(people: 3, median: 1_100_000, average: 1_300_000, lowest: 1_000_000, highest: 1_800_000)
  end

  it "shows where the money goes, the biggest team first" do
    person(1_000_000)
    person(900_000, title: sales)
    person(700_000, title: sales)

    expect(insights.by_department.map { |r| r.slice(:name, :people, :total) }).to eq(
      [ { name: "Sales", people: 2, total: 1_600_000 }, { name: "Engineering", people: 1, total: 1_000_000 } ]
    )
  end

  it "groups pay by completed years, moving up on the day itself" do
    person(500_000, joined: today - 10)
    person(600_000, joined: Date.new(2025, 12, 26)) # a day short of a year
    person(900_000, joined: Date.new(2025, 12, 25)) # a year today
    person(2_000_000, joined: Date.new(2016, 12, 25))

    expect(insights.by_years.map(&:values)).to eq(
      [ [ "Under 1", 2, 550_000 ], [ "1 to 3", 1, 900_000 ], [ "3 to 5", 0, nil ], [ "5 to 10", 0, nil ], [ "10 or more", 1, 2_000_000 ] ]
    )
  end

  it "adds up the pay people had on this day each year, and ends on today's total" do
    asha = person(1_000_000, joined: Date.new(2023, 6, 1))
    create(:salary_history, employee: asha, job_title: engineer, annual_salary: 1_100_000, added_on: Date.new(2025, 4, 1), reason: "annual_raise")
    create(:salary_history, employee: asha, job_title: engineer, annual_salary: 1_300_000, added_on: Date.new(2027, 4, 1), reason: "annual_raise")
    person(700_000, joined: Date.new(2022, 1, 1), last_working_day: Date.new(2024, 6, 30))

    growth = insights.growth
    expect(growth.map { |g| [ g[:on].year, g[:people], g[:total] ] }).to eq(
      [ [ 2021, 0, 0 ], [ 2022, 1, 700_000 ], [ 2023, 2, 1_700_000 ], [ 2024, 1, 1_000_000 ], [ 2025, 1, 1_100_000 ], [ 2026, 1, 1_100_000 ] ]
    )
    expect(growth.last[:total]).to eq(insights.totals[:total])
  end

  it "copes with a country where no one works" do
    expect(insights.as_json).to include(by_job: [], by_department: [])
    expect(insights.totals).to eq(people: 0, total: nil, median: nil, average: nil, lowest: nil, highest: nil)
  end
end
