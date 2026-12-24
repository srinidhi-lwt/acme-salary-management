require "rails_helper"

# HR starts from scratch (the 20 play people, pay up to 31 Mar 2024) and
# runs the cycles from FY 2023–24 on. They are published oldest first:
# each raise builds on the one before.
RSpec.describe "Appraisal cycles, published oldest first" do
  include ActiveSupport::Testing::TimeHelpers

  before do
    ReferenceData.load!
    SampleData::Generator.new(count: 20, as_of: Date.new(2026, 12, 23), random: Random.new(42), people: PlayPeople::LIST,
                              cycles: false).write!
    travel_to Date.new(2026, 12, 23)
  end

  after { travel_back }

  let(:hr) { User.first }

  def create(year)
    ReviewCycle.for_year(year, created_by: hr).tap do |cycle|
      cycle.save!
      PerformanceRatingsFile.new.load_into!(cycle)
      expect(RaiseRuleSet.new(review_cycle: cycle, user: hr, default: SampleData.past_default, exceptions: []).save).to be(true)
    end
  end

  def publication(cycle) = RoundPublication.new(cycle:, user: hr)

  it "starts with pay up to 31 Mar 2024 only: every later raise comes from a cycle" do
    expect(SalaryHistory.where(added_on: Date.new(2024, 4, 1)..).where.not(reason: "joining")).to be_empty
    expect(SalaryHistory.where(added_on: Date.new(2024, 4, 1)..).pluck(:reason).uniq).to eq([ "joining" ])
  end

  it "refuses a cycle while an older one is still a draft, then takes them in order" do
    cycles = (2023..2026).map { |year| create(year) }

    later = publication(cycles[2])
    expect(later.ready?).to be(false)
    expect(later.problems).to eq([ "Publish FY 2023–24 and FY 2024–25 first: cycles are published oldest first" ])
    expect(publication(cycles[2]).publish!).to be(false)
    expect(SalaryHistory.where.not(review_cycle_id: nil)).to be_empty

    cycles.each { |cycle| expect(publication(cycle).publish!).to be(true) }

    aarav = SalaryHistory.joins(:employee).where(employees: { full_name: "Aarav Sharma" }).chronological
    expect(aarav.where.not(review_cycle_id: nil).pluck(:added_on).map(&:year)).to eq([ 2024, 2025, 2026, 2027 ])
    expect(aarav.map(&:annual_salary).each_cons(2).all? { |a, b| b > a }).to be(true)
    # Promoted in FY 2024–25: his title moved up on 1 Apr 2025.
    expect(aarav.find_by(added_on: Date.new(2025, 4, 1))).to have_attributes(reason: "promotion")
    # The past raises are in force today; FY 2026–27's is upcoming, from 1 Apr 2027.
    expect(CurrentSalary.find_by(employee: aarav.first.employee).added_on).to eq(Date.new(2026, 4, 1))
  end

  it "offers no year older than a published cycle" do
    expect(ReviewCycle.years_to_create).to eq([ 2023, 2024, 2025, 2026, 2027 ])
    expect(publication(create(2024)).publish!).to be(true)
    expect(ReviewCycle.years_to_create).to eq([ 2025, 2026, 2027 ])
  end
end
