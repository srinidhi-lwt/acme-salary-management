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

  # Last year's default, and no raise for rated 6 in the United States: Jacob Miller.
  def apply_last_years_rules(exceptions: [])
    no_raise = { rating_level_ids: [ level[6].id ], country_ids: [ Country.find_by!(code: "US").id ], department_ids: [], raise_percent: 0 }
    expect(RaiseRuleSet.new(review_cycle: cycle, user: hr, default: SampleData.past_default, exceptions: [ no_raise, *exceptions ]).save).to be(true)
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
    expect(preview.unchanged).to eq(1) # Jacob Miller

    expect { expect(publication.publish!).to be(true) }.to change(SalaryHistory, :count).by(14)
    expect(cycle.reload.status).to eq("raised")

    aarav = latest("Aarav Sharma")
    base = before("Aarav Sharma").annual_salary
    expect(aarav).to have_attributes(added_on: Date.new(2027, 4, 1), reason: "annual_raise", review_cycle: cycle, recorded_by: hr,
                                     annual_salary: (base * 1.14).round(2), variable_pay_amount: nil, rsu_amount: nil)

    priya = latest("Priya Nair")
    expect(priya.reason).to eq("promotion")
    expect(priya.job_title.level).to eq(before("Priya Nair").job_title.level + 1)
    expect(priya.annual_salary).to eq((before("Priya Nair").annual_salary * 1.15).round(2))
  end

  it "gives half to someone who joined 6 to 12 months before, and nothing to those left out" do
    apply_last_years_rules(exceptions: SampleData.past_overrides)
    publication.publish!

    base = before("Arjun Das").annual_salary
    # Rated 10 and promoted, in India: half of (18% + 5%), half of the ₹2,00,000 RSUs and ₹5,00,000 variable pay.
    expect(latest("Arjun Das")).to have_attributes(annual_salary: (base * 1.115).round(2), rsu_amount: 100_000,
                                                   variable_pay_amount: 250_000, reason: "promotion")
    [ "Jacob Miller", "Vikram Singh", "Daniel Garcia", "Noah Wilson", "Rahul Verma", "James Anderson" ].each do |name|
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

  it "checks it is still a draft inside the save: of two publishes opened at once, only one adds lines" do
    apply_last_years_rules
    first_tab = publication
    second_tab = publication
    expect(first_tab.ready?).to be(true)
    expect(second_tab.ready?).to be(true) # both opened while it was a draft

    expect(first_tab.publish!).to be(true)
    expect { expect(second_tab.publish!).to be(false) }.not_to change(SalaryHistory, :count)
    expect(second_tab.problems).to eq([ "FY 2026–27 is already published" ])
    expect(SalaryHistory.where(review_cycle: cycle).count).to eq(14)
  end

  it "saves nothing, and stays a draft, if the save fails part way" do
    apply_last_years_rules
    preview = publication
    saved_rows = 0
    allow(preview).to receive(:row).and_wrap_original do |original, line|
      saved_rows += 1
      saved_rows == 10 ? original.call(line).merge(annual_salary: 0) : original.call(line) # refused by the database
    end

    lines_before = SalaryHistory.count
    expect { preview.publish! }.to raise_error(ActiveRecord::CheckViolation)
    expect(SalaryHistory.count).to eq(lines_before)
    expect(cycle.reload.status).to eq("draft")
  end

  it "lets the database refuse a second line for one person in one cycle" do
    apply_last_years_rules
    publication.publish!
    line = latest("Aarav Sharma")

    copy = line.attributes.except("id", "created_at", "updated_at").merge(created_at: Time.current, updated_at: Time.current)
    expect { SalaryHistory.insert_all!([ copy ]) }.to raise_error(ActiveRecord::RecordNotUnique)
  end

  it "sets aside someone who already has pay from the raise date, and everyone else goes ahead" do
    apply_last_years_rules
    create(:salary_history, employee: person["Aarav Sharma"], job_title: latest("Aarav Sharma").job_title,
                            annual_salary: 2_000_000, added_on: cycle.raise_effective_on, reason: "annual_raise")

    attempt = publication
    expect { expect(attempt.publish!).to be(true) }.to change(SalaryHistory, :count).by(13)
    expect(attempt.set_aside.map { |s| [ s.employee.full_name, s.reason ] }).to eq([ [ "Aarav Sharma", "Already has pay from 1 Apr 2027" ] ])
    expect(latest("Aarav Sharma").annual_salary).to eq(2_000_000)
    expect(cycle.reload.status).to eq("raised")
  end

  it "sets aside someone promoted past the top title" do
    apply_last_years_rules
    priya = person["Priya Nair"]
    line = latest("Priya Nair")
    top = JobTitle.where(department: line.job_title.department).order(:level).last
    create(:salary_history, employee: priya, job_title: top, annual_salary: line.annual_salary, added_on: line.added_on,
                            reason: "correction", note: "Wrong title")

    expect(publication.set_aside.map(&:reason)).to eq([ "Promoted, but already #{top.title}, the top title" ])
    expect(publication.lines.size).to eq(13)
  end

  it "says the same people were set aside once published, whatever pay they get later" do
    apply_last_years_rules
    aarav = person["Aarav Sharma"]
    title = latest("Aarav Sharma").job_title
    create(:salary_history, employee: aarav, job_title: title, annual_salary: 2_000_000, added_on: cycle.raise_effective_on, reason: "annual_raise")
    publication.publish!
    jacob = person["Jacob Miller"] # a 0% raise, not set aside
    create(:salary_history, employee: jacob, job_title: latest("Jacob Miller").job_title, annual_salary: 200_000,
                            added_on: cycle.raise_effective_on, reason: "annual_raise")

    published = PublishedRound.new(cycle.reload)
    expect(published.set_aside.map { |s| [ s.employee, s.reason ] }).to eq([ [ aarav, "Already has pay from 1 Apr 2027" ] ])
    expect(published.unchanged_people.map(&:first)).to eq([ jacob ])
  end
end
