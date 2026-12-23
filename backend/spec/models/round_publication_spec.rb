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

  # Last year's default: the raise, promotion, bonus % and RSU amount per rating.
  def apply_last_years_rules(exceptions: [])
    expect(RaiseRuleSet.new(review_cycle: cycle, user: hr, default: SampleData.past_default, exceptions:).save).to be(true)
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
                                     rsu_grant_value: 6_000_000)

    priya = latest("Priya Nair")
    expect(priya.reason).to eq("promotion")
    expect(priya.job_title.level).to eq(before("Priya Nair").job_title.level + 1)
    expect(priya.annual_salary).to eq((before("Priya Nair").annual_salary * 1.15).round(2))
  end

  it "grants the rule's RSU amount, not a share of pay: half to someone who joined 6 to 12 months before" do
    india = Country.find_by!(code: "IN")
    apply_last_years_rules(exceptions: [ { rating_level_ids: [ level[6].id ], country_ids: [ india.id ], department_ids: [],
                                           raise_percent: 5, bonus_percent: 3, rsu_amounts: { india.id => 1_000_001 } } ])
    publication.publish!

    base = before("Arjun Das").annual_salary
    expect(latest("Arjun Das")).to have_attributes(annual_salary: (base * 1.025).round(2), bonus_amount: (base * 0.015).round(2),
                                                   rsu_grant_value: BigDecimal("500000.5"))
    expect(latest("Chloé Roy").rsu_grant_value).to be_nil # rated 6 in Canada: the override is India's
    expect(latest("Kavya Iyer").rsu_grant_value).to eq(10_000_000) # rated 10 in India
    expect(latest("Wei Ling Tan").rsu_grant_value).to eq(90_000) # rated 9 in Singapore, in S$
    expect(latest("Emily Carter").rsu_grant_value).to be_nil # rated 8: no RSU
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
