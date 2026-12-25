require "rails_helper"

RSpec.describe EmployeeSearch do
  let(:today) { Date.new(2026, 12, 18) }
  let(:india) { create(:country, code: "IN", name: "India", currency: "INR") }
  let(:us) { create(:country, code: "US", name: "United States", currency: "USD") }
  let(:engineering) { create(:department, name: "Engineering") }
  let(:sales) { create(:department, name: "Sales") }
  let(:engineer) { create(:job_title, title: "Software Engineer", department: engineering, level: 1) }
  let(:lead) { create(:job_title, title: "Lead Engineer", department: engineering, level: 3) }
  let(:sales_exec) { create(:job_title, title: "Sales Executive", department: sales, level: 1) }

  def person(name, country: india, title: engineer, salary: 1_000_000, joined: Date.new(2020, 1, 1), **attrs)
    create(:employee, :with_salary, full_name: name, email: "#{name.parameterize(separator: ".")}@acme.example",
                                    country:, job_title: title, annual_salary: salary, joined_on: joined, **attrs)
  end

  def names(params = {})
    described_class.new(params, today:).call.employees.map(&:full_name)
  end

  describe "status" do
    before do
      person("Ananya Rao")
      person("Arjun Sharma", last_working_day: Date.new(2025, 10, 31))
      person("Asha Nair", last_working_day: Date.new(2027, 1, 31))
    end

    it "shows only active people by default, including those serving their notice" do
      expect(names).to eq([ "Ananya Rao", "Asha Nair" ])
    end

    it "can show only the people on notice" do
      expect(names(status: "on_notice")).to eq([ "Asha Nair" ])
    end

    it "can show people who left, or everyone" do
      expect(names(status: "left")).to eq([ "Arjun Sharma" ])
      expect(names(status: "all")).to eq([ "Ananya Rao", "Arjun Sharma", "Asha Nair" ])
    end
  end

  describe "search" do
    let!(:ananya) { person("Ananya Rao") }

    before { person("Rohan Mehta") }

    it "matches any part of the name or email, ignoring capitals" do
      expect(names(q: "RAO")).to eq([ "Ananya Rao" ])
      expect(names(q: "rohan.me")).to eq([ "Rohan Mehta" ])
    end

    it "finds one person by employee code or by its number" do
      expect(names(q: ananya.code.downcase)).to eq([ "Ananya Rao" ])
      expect(names(q: ananya.id.to_s)).to eq([ "Ananya Rao" ])
    end

    it "treats % and _ as plain characters" do
      expect(names(q: "%")).to be_empty
    end
  end

  describe "filters" do
    before do
      person("Ananya Rao", title: lead)
      person("James Carter", country: us, title: sales_exec, salary: 98_000)
      person("Priya Nair", employment_type: "contractor")
    end

    it "filters by one or more countries, by code" do
      expect(names(country: "US")).to eq([ "James Carter" ])
      expect(names(country: "IN,US").size).to eq(3)
    end

    it "filters by department and job title from the current salary line" do
      expect(names(department: sales.id.to_s)).to eq([ "James Carter" ])
      expect(names(job_title: [ lead.id.to_s ])).to eq([ "Ananya Rao" ])
    end

    it "filters by employment type" do
      expect(names(employment_type: "contractor")).to eq([ "Priya Nair" ])
    end

    it "combines filters" do
      expect(names(country: "IN", department: engineering.id.to_s, employment_type: "full_time")).to eq([ "Ananya Rao" ])
    end
  end

  describe "years at ACME" do
    before do
      person("New Joiner", joined: Date.new(2026, 6, 1))
      person("Five Years", joined: Date.new(2021, 12, 18))
      person("Ten Years", joined: Date.new(2016, 1, 4))
      person("Left After Two", joined: Date.new(2015, 1, 1), last_working_day: Date.new(2017, 1, 1))
    end

    it "finds people under a year, or at least N years, counted to today" do
      expect(names(tenure: "under_1")).to eq([ "New Joiner" ])
      expect(names(tenure: "5")).to eq([ "Five Years", "Ten Years" ])
      expect(names(tenure: "10")).to eq([ "Ten Years" ])
    end

    it "counts someone serving their notice only up to today" do
      person("Leaving Soon", joined: Date.new(2026, 1, 1), last_working_day: Date.new(2027, 2, 1))

      expect(names(tenure: "under_1")).to include("Leaving Soon")
      expect(names(tenure: "1")).not_to include("Leaving Soon")
    end

    it "counts people who left only up to their exit date" do
      expect(names(status: "left", tenure: "3")).to be_empty
      expect(names(status: "left", tenure: "1")).to eq([ "Left After Two" ])
    end
  end

  describe "sorting" do
    before do
      person("Bea", salary: 3_000_000, joined: Date.new(2018, 1, 1))
      person("Amit", salary: 1_000_000, joined: Date.new(2022, 1, 1))
      person("Cole", country: us, salary: 500_000, joined: Date.new(2020, 1, 1))
    end

    it "sorts by name by default, and by joining date" do
      expect(names).to eq(%w[Amit Bea Cole])
      expect(names(sort: "joined", dir: "desc")).to eq(%w[Amit Cole Bea])
    end

    it "sorts by salary only when exactly one country is chosen" do
      expect(names(country: "IN", sort: "salary", dir: "desc")).to eq(%w[Bea Amit])
      expect(names(sort: "salary", dir: "desc")).to eq(%w[Cole Bea Amit])
    end
  end

  describe "pages" do
    before { 3.times { |i| person("Person #{i}") } }

    it "gives 50 a page by default, at most 100, with the total" do
      result = described_class.new({ per_page: "2", page: "2" }, today:).call

      expect(result.employees.size).to eq(1)
      expect(result.total).to eq(3)
      expect(described_class.new({}, today:).call.per_page).to eq(50)
      expect(described_class.new({ per_page: "900" }, today:).call.per_page).to eq(100)
    end
  end

  describe "#stats" do
    def stats(params = {}) = described_class.new(params, today:).stats

    before do
      person("Ananya Rao", salary: 1_000_000)
      person("Kavya Iyer", salary: 2_000_001, title: sales_exec, employment_type: "contractor")
      person("Rohan Das", salary: 3_000_000, joined: Date.new(2026, 6, 1), last_working_day: Date.new(2027, 1, 31))
      person("Arjun Sharma", last_working_day: Date.new(2026, 3, 31))
      person("Mia Clark", country: us, salary: 90_000)
    end

    it "counts the people the filters find, with pay by country in its own currency" do
      result = stats

      expect(result.slice(:people, :on_notice, :joined_last_year, :left_last_year))
        .to eq(people: 4, on_notice: 1, joined_last_year: 1, left_last_year: 1)
      expect(result[:by_employment_type]).to eq("full_time" => 3, "contractor" => 1)
      expect(result[:by_country]).to eq([
        { code: "IN", name: "India", currency: "INR", people: 3, average_salary: 2_000_000,
          median_salary: 2_000_001, total_salary: 6_000_001, lowest_salary: 1_000_000,
          highest_salary: 3_000_000 },
        { code: "US", name: "United States", currency: "USD", people: 1, average_salary: 90_000,
          median_salary: 90_000, total_salary: 90_000, lowest_salary: 90_000,
          highest_salary: 90_000 }
      ])
      # Numbers, not text, so the screens can format them.
      expect(result[:by_country].first.values_at(:total_salary, :lowest_salary, :highest_salary)).to all(be_a(Float))
      expect(result[:by_department]).to eq([ { id: engineering.id, name: "Engineering", people: 3 }, { id: sales.id, name: "Sales", people: 1 } ])
    end

    it "follows the filters, but still counts who left when only active people are shown" do
      expect(stats(country: "US")[:people]).to eq(1)
      expect(stats(department: sales.id.to_s)[:by_department]).to eq([ { id: sales.id, name: "Sales", people: 1 } ])
      expect(stats(country: "IN")[:left_last_year]).to eq(1)
      expect(stats(status: "left")[:people]).to eq(1)
    end
  end
end
