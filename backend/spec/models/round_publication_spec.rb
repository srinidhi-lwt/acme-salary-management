require "rails_helper"

RSpec.describe RoundPublication do
  before do
    ReferenceData.load!
    SampleData::Generator.new(count: 20, as_of: Date.new(2026, 12, 23), random: Random.new(42), people: PlayPeople::LIST).write!
  end

  let(:hr) { User.first }
  let(:cycle) { ReviewCycle.find_by!(status: "draft") }
  let(:level) { RatingLevel.all.index_by(&:score) }
  let(:person) { ->(name) { Employee.find_by!(full_name: name) } }

  # Last year's default: the raise, promotion, bonus and RSU per rating.
  def apply_last_years_rules
    default = RatingLevel.by_score.map do |l|
      { rating_level_id: l.id, raise_percent: SampleData::PAST_RAISE_PERCENT[l.score],
        promotion_extra_percent: l.promotion_allowed? ? SampleData::PROMOTION_EXTRA_PERCENT : nil,
        bonus_percent: SampleData::PAST_BONUS_PERCENT[l.score], rsu_percent: SampleData::PAST_RSU_PERCENT[l.score] }
    end
    expect(RaiseRuleSet.new(review_cycle: cycle, user: hr, default:, exceptions: []).save).to be(true)
  end

  def publication = described_class.new(cycle:, user: hr)
  def latest(name) = SalaryHistory.where(employee: person[name]).chronological.last
  def before(name) = SalaryHistory.where(employee: person[name]).where(added_on: ...cycle.raise_effective_on).chronological.last

  it "needs rules first" do
    preview = publication
    expect(preview.ready?).to be(false)
    expect(preview.problems).to eq([ "Apply rules for FY 2026–27 first" ])
  end

  it "adds one exact line per person in the round, dated the raise date, and publishes the cycle" do
    apply_last_years_rules
    preview = publication
    expect(preview.lines.size).to eq(14)
    expect(preview.unchanged).to eq(1) # Jacob Miller, rated 5

    expect { expect(publication.publish!).to be(true) }.to change(SalaryHistory, :count).by(14)
    expect(cycle.reload.status).to eq("raised")

    aarav = latest("Aarav Sharma")
    base = before("Aarav Sharma").annual_salary
    expect(aarav).to have_attributes(added_on: Date.new(2027, 4, 1), reason: "annual_raise", review_cycle: cycle, recorded_by: hr,
                                     annual_salary: (base * 1.14).round(2), bonus_amount: (base * 0.12).round(2),
                                     rsu_grant_value: (base * 0.10).round(2))

    priya = latest("Priya Nair")
    expect(priya.reason).to eq("promotion")
    expect(priya.job_title.level).to eq(before("Priya Nair").job_title.level + 1)
    expect(priya.annual_salary).to eq((before("Priya Nair").annual_salary * 1.15).round(2))
  end

  it "gives half to someone who joined 6 to 12 months before, and nothing to those left out" do
    apply_last_years_rules
    publication.publish!

    base = before("Arjun Das").annual_salary
    expect(latest("Arjun Das")).to have_attributes(annual_salary: (base * 1.025).round(2), bonus_amount: (base * 0.015).round(2),
                                                   rsu_grant_value: nil)
    [ "Jacob Miller", "Harry Taylor", "Felix Wagner", "Noah Wilson", "Arjun Raj", "Ethan Martin" ].each do |name|
      expect(latest(name).added_on).to be < cycle.raise_effective_on
    end
  end

  it "can't publish twice, and the rules are locked afterwards" do
    apply_last_years_rules
    publication.publish!

    again = publication
    expect(again.publish!).to be(false)
    expect(again.problems).to eq([ "FY 2026–27 is already published" ])
    expect(RaiseRuleSet.new(review_cycle: cycle.reload, user: hr, default: [], exceptions: []).save).to be(false)
  end

  it "saves nothing when someone already has pay on or after the raise date" do
    apply_last_years_rules
    create(:salary_history, employee: person["Aarav Sharma"], job_title: latest("Aarav Sharma").job_title,
                            annual_salary: 2_000_000, added_on: cycle.raise_effective_on, reason: "annual_raise")

    attempt = publication
    expect { attempt.publish! }.not_to change(SalaryHistory, :count)
    expect(attempt.problems).to eq([ "Aarav Sharma already has pay from 1 Apr 2027, on or after the raise date" ])
    expect(cycle.reload.status).to eq("draft")
  end
end
