require "rails_helper"

RSpec.describe PayChangeList do
  let(:today) { Date.new(2026, 12, 25) }
  let(:junior) { create(:job_title) }
  let(:senior) { create(:job_title, title: "Senior Software Engineer", level: 2) }
  let(:seller) { create(:job_title, title: "Sales Executive", department: create(:department, name: "Sales")) }
  let(:us) { create(:country, code: "US", name: "United States", currency: "USD") }

  def hire(name, pay, title: junior, **rest) = create(:employee, :with_salary, full_name: name, annual_salary: pay, job_title: title, **rest)
  def change(employee, pay, on, reason: "annual_raise", title: junior, **rest)
    create(:salary_history, employee:, job_title: title, annual_salary: pay, added_on: on, reason:, **rest)
  end

  def list(params = {}) = described_class.new(params, today:).as_json
  def names(params = {}) = list(params)[:changes].map { |c| c[:full_name] }

  it "lists each change with the pay and job before it, newest first, without joining lines" do
    asha = hire("Asha Rao", 1_000_000)
    change(asha, 1_100_000, Date.new(2025, 4, 1))
    change(asha, 1_320_000, Date.new(2027, 4, 1), reason: "promotion", title: senior)

    result = list
    expect(result[:meta]).to eq(total: 2, page: 1, per_page: 50)
    expect(result[:changes].first).to include(full_name: "Asha Rao", reason: "promotion", title_before: "Software Engineer",
                                              job_title: "Senior Software Engineer", salary_before: 1_100_000, salary_after: 1_320_000,
                                              percent: 20.0, upcoming: true)
    expect(result[:changes].last).to include(salary_before: 1_000_000, percent: 10.0, upcoming: false)
  end

  it "compares with the line saved just before when two share a date" do
    asha = hire("Asha Rao", 1_000_000)
    change(asha, 1_300_000, Date.new(2025, 4, 1))
    change(asha, 1_200_000, Date.new(2025, 4, 1), reason: "correction", note: "Typo")

    expect(list[:changes].first).to include(reason: "correction", salary_before: 1_300_000, salary_after: 1_200_000, percent: -7.7)
  end

  it "filters by reason, country, department and date, together" do
    change(hire("Asha", 1_000_000), 1_100_000, Date.new(2025, 4, 1))
    change(hire("Bea", 100_000, country: us), 110_000, Date.new(2026, 4, 1))
    change(hire("Cole", 500_000, title: seller), 550_000, Date.new(2026, 5, 1), title: seller)
    change(hire("Dev", 900_000), 990_000, Date.new(2026, 6, 1), reason: "promotion", title: senior)

    expect(names).to eq(%w[Dev Cole Bea Asha])
    expect(names(reason: "promotion")).to eq(%w[Dev])
    expect(names(country: "IN")).to eq(%w[Dev Cole Asha])
    expect(names(department: seller.department_id.to_s)).to eq(%w[Cole])
    expect(names(since: "2026-05-01")).to eq(%w[Dev Cole])
    expect(names(country: "IN", reason: "annual_raise", since: "2026-01-01")).to eq(%w[Cole])
  end

  it "ignores filters that make no sense" do
    change(hire("Asha", 1_000_000), 1_100_000, Date.new(2025, 4, 1))

    expect(names(reason: "joining", since: "32/13/2026", page: "x", country: [ "IN" ])).to eq(%w[Asha])
  end

  it "pages 50 at a time, and gives every row for the download" do
    stub_const("PayChangeList::PER_PAGE", 2)
    3.times { |i| change(hire("Person #{i}", 1_000_000), 1_100_000, Date.new(2025, 4 + i, 1)) }

    expect(names(page: "2")).to eq([ "Person 0" ])
    expect(described_class.new({}, today:).enum_for(:each_row).map { |c| c[:full_name] }).to eq([ "Person 2", "Person 1", "Person 0" ])
  end
end
