require "rails_helper"

# The appraisal scenarios HR gave, on the 20 play people, with numbers of
# our own (the app takes any): what each person gets from publishing a
# cycle, part by part, and from which rule.
#
#   Default: 6 → 4% · 7 → 6% · 8 → 11% (+6% if promoted)
#            9 → 16% (+6% if promoted) · 10 → 22% (+6% if promoted)
#   Override 1: rated 10 in India gets ₹4,00,000 variable pay and ₹3,00,000 RSUs
#   Override 2: rated 10 in the United States gets $9,000 variable pay and $12,000 RSUs
#   Override 3: rated 6 in the United States gets no raise
RSpec.describe "Appraisal scenarios" do
  before do
    ReferenceData.load!
    SampleData::Generator.new(count: 20, as_of: Date.new(2026, 12, 23), random: Random.new(42), people: PlayPeople::LIST).write!
    default = { 6 => [ 4, nil ], 7 => [ 6, nil ], 8 => [ 11, 6 ], 9 => [ 16, 6 ], 10 => [ 22, 6 ] }
              .map { |score, (raise, promo)| { rating_level_id: level[score].id, raise_percent: raise, promotion_extra_percent: promo } }
    overrides = { "IN" => [ 400_000, 300_000 ], "US" => [ 9_000, 12_000 ] }.map do |code, (pay, rsu)|
      { rating_level_ids: [ level[10].id ], country_ids: [ Country.find_by!(code:).id ], department_ids: [],
        variable_pay_amount: pay, rsu_amount: rsu }
    end
    overrides << { rating_level_ids: [ level[6].id ], country_ids: [ Country.find_by!(code: "US").id ], department_ids: [], raise_percent: 0 }
    expect(RaiseRuleSet.new(review_cycle: cycle, user: User.first, default:, exceptions: overrides).save).to be(true)
    expect(RoundPublication.new(cycle:, user: User.first).publish!).to be(true)
  end

  let(:cycle) { ReviewCycle.find_by!(status: "draft") }
  let(:level) { RatingLevel.all.index_by(&:score) }

  def person(name) = Employee.find_by!(full_name: name)
  def before(name) = SalaryHistory.where(employee: person(name)).where(added_on: ...cycle.raise_effective_on).chronological.last
  def new_line(name) = SalaryHistory.find_by(employee: person(name), review_cycle: cycle)

  # [raise %, variable pay, RSU amount] as the line holds them.
  def got(name)
    line = new_line(name)
    raised = ((line.annual_salary / before(name).annual_salary - 1) * 100).round(2)
    [ raised.to_f, line.variable_pay_amount&.to_f, line.rsu_amount&.to_f ]
  end

  it "A · rated 6, with a 0% rule: no raise, no variable pay, no RSUs (no new line)" do
    expect(new_line("Jacob Miller")).to be_nil
  end

  it "B · rated 6: the raise only" do
    expect(got("Ishaan Patel")).to eq([ 4.0, nil, nil ])
  end

  it "C · rated 7: the raise only" do
    expect(got("Rohan Mehta")).to eq([ 6.0, nil, nil ])
  end

  it "D · rated 8, not promoted: the raise only, no promotion %" do
    expect(got("Emily Carter")).to eq([ 11.0, nil, nil ])
    expect(new_line("Emily Carter").reason).to eq("annual_raise")
  end

  it "D · rated 8, promoted: raise + promotion %, next title" do
    expect(got("Priya Nair")).to eq([ 17.0, nil, nil ])
    expect(new_line("Priya Nair")).to have_attributes(reason: "promotion", job_title: having_attributes(level: 2))
  end

  it "E · rated 9, not promoted: the raise only, no promotion %" do
    expect(got("Aarav Sharma")).to eq([ 16.0, nil, nil ])
  end

  it "E · rated 9, promoted: raise + promotion %" do
    expect(got("Neha Gupta")).to eq([ 22.0, nil, nil ])
    expect(new_line("Neha Gupta").reason).to eq("promotion")
  end

  it "F · rated 10, promoted, India: raise + promotion %, RSUs, variable pay in rupees" do
    expect(got("Kavya Iyer")).to eq([ 28.0, 400_000.0, 300_000.0 ])
    expect(new_line("Kavya Iyer").currency).to eq("INR")
  end

  it "F · rated 10, not promoted, United States: raise, RSUs, variable pay in dollars; no promotion %" do
    expect(got("Sophia Davis")).to eq([ 22.0, 9_000.0, 12_000.0 ])
    expect(new_line("Sophia Davis").currency).to eq("USD")
  end

  it "G · rated 10, promoted, joined 6 to 12 months before: half of every part" do
    expect(got("Arjun Das")).to eq([ 14.0, 200_000.0, 150_000.0 ])
  end

  it "H · on notice (leaving within 60 days of the raise date): not in the cycle" do
    expect(new_line("Vikram Singh")).to be_nil
  end

  it "joined less than 6 months before, left, or a contractor: nothing" do
    [ "Daniel Garcia", "James Anderson", "Noah Wilson", "Rahul Verma" ].each { |name| expect(new_line(name)).to be_nil }
  end
end
