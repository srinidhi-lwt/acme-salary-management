require "rails_helper"

RSpec.describe SampleData do
  let(:as_of) { Date.new(2026, 12, 1) }

  before { ReferenceData.load! }

  def generator(seed: 7, count: 300)
    SampleData::Generator.new(count:, as_of:, random: Random.new(seed))
  end

  describe "building" do
    let(:built) { generator.build }
    let(:employees) { built.first }
    let(:lines) { built[1] }
    let(:reviews) { built[2] }
    let(:lines_by_employee) { lines.group_by { |line| line[:employee_id] } }

    it "makes the requested number of people, each with a unique email" do
      expect(employees.size).to eq(300)
      expect(employees.map { |e| e[:email] }.uniq.size).to eq(300)
    end

    it "is the same every time for the same seed and date" do
      expect(generator.build).to eq(generator.build)
      expect(generator(seed: 8).build).not_to eq(built)
    end

    it "starts every history with a joining line on the joining date" do
      employees.each do |employee|
        first = lines_by_employee.fetch(employee[:id]).first
        expect(first).to include(reason: "joining", added_on: employee[:joined_on])
      end
    end

    it "gives some people a last working day, never before they joined" do
      leavers = employees.select { |e| e[:last_working_day] }
      expect(leavers).not_to be_empty
      expect(leavers).to all(satisfy { |e| e[:last_working_day] > e[:joined_on] })
    end

    it "spreads the lines across the HR team" do
      expect(lines.map { |l| l[:recorded_by_id] }.uniq).to match_array(User.pluck(:id))
    end

    it "records each line on the day it applies from, never after the data's date" do
      expect(lines).to all(satisfy { |l| l[:created_at].to_date == l[:added_on] && l[:added_on] <= as_of })
    end

    it "builds each person's lines oldest first, so the last saved is today's salary" do
      lines_by_employee.each_value do |lines|
        lines.each_cons(2) { |older, newer| expect(newer[:added_on]).to be >= older[:added_on] }
      end
    end

    it "never adds a line after someone has left" do
      employees.select { |e| e[:last_working_day] }.each do |employee|
        expect(lines_by_employee.fetch(employee[:id]).map { |l| l[:added_on] }).to all(be <= employee[:last_working_day])
      end
    end

    it "makes promotions a step up in level with more pay, and raises more pay with the same title" do
      titles = JobTitle.all.index_by(&:id)

      lines_by_employee.each_value do |lines|
        lines.each_cons(2) do |older, newer|
          case newer[:reason]
          when "promotion"
            expect(titles[newer[:job_title_id]].level).to eq(titles[older[:job_title_id]].level + 1)
            expect(newer[:annual_salary]).to be > older[:annual_salary]
          when "annual_raise"
            expect(newer[:job_title_id]).to eq(older[:job_title_id])
            expect(newer[:annual_salary]).to be > older[:annual_salary]
          end
        end
      end
    end
  end

  describe "review cycles and ratings" do
    let(:built) { generator.build }
    let(:employees) { built[0].index_by { |e| e[:id] } }
    let(:lines) { built[1] }
    let(:reviews) { built[2] }
    let(:cycles) { generator.cycles.index_by { |c| c[:id] } }
    let(:scores) { RatingLevel.pluck(:id, :score).to_h }

    it "has one April-to-March cycle a year, raised once its raise date has passed" do
      names = generator.cycles.map { |c| c[:name] }
      expect(names.first).to eq("FY 2012–13")
      expect(names.last).to eq("FY 2026–27")
      expect(generator.cycles.last).to include(starts_on: Date.new(2026, 4, 1), ends_on: Date.new(2027, 3, 31),
                                               raise_effective_on: Date.new(2027, 4, 1), status: "draft")
      expect(generator.cycles[0..-2].map { |c| c[:status] }.uniq).to eq([ "raised" ])
    end

    it "rates full-time people only, once per cycle, while they work here" do
      expect(reviews).not_to be_empty
      expect(reviews.map { |r| employees.fetch(r[:employee_id])[:employment_type] }.uniq).to eq([ "full_time" ])
      expect(reviews.map { |r| r.values_at(:employee_id, :review_cycle_id) }.uniq.size).to eq(reviews.size)
      reviews.each do |review|
        employee = employees.fetch(review[:employee_id])
        expect(review[:rated_on]).to be >= employee[:joined_on]
        expect(review[:rated_on]).to be <= (employee[:last_working_day] || as_of)
      end
    end

    it "promotes only people rated 8 or more" do
      expect(reviews.select { |r| r[:promoted] }.map { |r| scores.fetch(r[:rating_level_id]) }).to all(be >= 8)
      expect(reviews.count { |r| r[:promoted] }).to be_positive
    end

    it "links each round's raise to a raised cycle, on its raise date, for someone rated in it" do
      from_rounds = lines.select { |l| l[:review_cycle_id] }
      expect(from_rounds.map { |l| l[:reason] }.uniq).to match_array(%w[annual_raise promotion])
      rated = reviews.to_h { |r| [ r.values_at(:employee_id, :review_cycle_id), r ] }
      from_rounds.each do |line|
        cycle = cycles.fetch(line[:review_cycle_id])
        expect(cycle[:status]).to eq("raised")
        expect(line[:added_on]).to eq(cycle[:raise_effective_on])
        review = rated.fetch([ line[:employee_id], line[:review_cycle_id] ])
        expect(review[:promoted]).to eq(line[:reason] == "promotion")
      end
    end

    it "gives variable pay and RSUs only on cycle lines, to the top rating, as its rules say" do
      cycle_lines = lines.select { |l| l[:review_cycle_id] }
      expect(lines.reject { |l| l[:review_cycle_id] }.none? { |l| l[:variable_pay_amount] || l[:rsu_amount] }).to be(true)
      expect(lines.none? { |l| l.key?(:bonus_amount) }).to be(true)

      top = cycle_lines.select { |l| l[:variable_pay_amount] }
      expect(top).not_to be_empty
      expect(top.all? { |l| l[:rsu_amount].to_d.positive? }).to be(true)
      expect(cycle_lines.count { |l| l[:rsu_amount] }).to eq(top.size)
      india = Country.find_by!(code: "IN").id
      full = top.select { |l| l[:country_id] == india }.map { |l| l[:variable_pay_amount] }.uniq
      expect(full - [ 250_000 ]).to eq([ 500_000 ]) # half for the newly joined
    end

    it "gives no round raise to contractors or to anyone in the draft cycle" do
      contractors = employees.values.select { |e| e[:employment_type] == "contractor" }.map { |e| e[:id] }
      expect(lines.select { |l| contractors.include?(l[:employee_id]) }.filter_map { |l| l[:review_cycle_id] }).to be_empty
      expect(lines.map { |l| l[:review_cycle_id] }).not_to include(generator.cycles.last[:id])
    end
  end

  describe "the 20 play people" do
    let(:as_of) { Date.new(2026, 12, 23) }
    let(:built) { SampleData::Generator.new(count: 20, as_of:, random: Random.new(42), people: PlayPeople::LIST).build }
    let(:employees) { built[0] }
    let(:running) { SampleData::Generator.new(count: 20, as_of:, random: Random.new(42)).cycles.last }

    it "makes exactly the listed people, in India and the United States and four departments" do
      expect(employees.map { |e| e[:full_name] }).to eq(PlayPeople::LIST.map { |p| p[:name] })
      expect(PlayPeople::LIST.map { |p| p[:country] }.uniq).to match_array(PlayPeople::COUNTRIES)
      expect(PlayPeople::LIST.map { |p| p[:department] }.uniq).to match_array(PlayPeople::DEPARTMENTS)
      expect(employees.count { |e| e[:employment_type] == "contractor" }).to eq(2)
    end

    it "rates them in the running cycle as listed, and promotes only there" do
      in_running = built[2].select { |r| r[:review_cycle_id] == running[:id] }
      expect(in_running.size).to eq(17)
      by_name = in_running.to_h { |r| [ employees[r[:employee_id] - 1][:full_name], r ] }
      expect(RatingLevel.find(by_name["Jacob Miller"][:rating_level_id]).score).to eq(6)
      expect(by_name.select { |_, r| r[:promoted] }.keys).to match_array([ "Priya Nair", "Kavya Iyer", "Neha Gupta", "Arjun Das" ])
      expect(built[2].count { |r| r[:promoted] }).to eq(4)
    end

    it "clears a rating the scale no longer has, left over from older sample data" do
      RatingLevel.insert!({ score: 5, out_of: 10, label: "Did not meet expectations" })

      SampleData::Generator.new(count: 20, as_of:, random: Random.new(42), people: PlayPeople::LIST).write!

      expect(RatingLevel.by_score.pluck(:score)).to eq((6..10).to_a)
    end

    it "keeps only the rounds from rounds_from, with their ratings and rules; earlier raises have no round" do
      generator = SampleData::Generator.new(count: 20, as_of:, random: Random.new(42), people: PlayPeople::LIST,
                                            rounds_from: PlayPeople::ROUNDS_FROM)
      generator.write!

      expect(ReviewCycle.order(:starts_on).pluck(:name, :status)).to eq([ [ "FY 2025–26", "raised" ], [ "FY 2026–27", "draft" ] ])
      expect(PerformanceReview.distinct.pluck(:review_cycle_id)).to match_array(ReviewCycle.pluck(:id))
      expect(RaiseRuleBatch.joins(:review_cycle).pluck("review_cycles.name")).to eq([ "FY 2025–26" ])
      expect(SalaryHistory.where.not(review_cycle_id: nil).distinct.pluck(:review_cycle_id)).to eq([ ReviewCycle.find_by!(name: "FY 2025–26").id ])
      expect(SalaryHistory.where(review_cycle_id: nil).where.not(variable_pay_amount: nil)).to be_empty
      expect(SalaryHistory.where(review_cycle_id: nil, reason: "annual_raise").count).to be_positive
    end

    it "can start from scratch: the people and their joining pay, with no cycles, ratings or rules" do
      SampleData::Generator.new(count: 20, as_of:, random: Random.new(42), people: PlayPeople::LIST, cycles: false).write!

      expect(Employee.count).to eq(20)
      expect([ ReviewCycle, PerformanceReview, RaiseRuleBatch, RaiseRule ].map(&:count)).to eq([ 0, 0, 0, 0 ])
      expect(SalaryHistory.where.not(review_cycle_id: nil)).to be_empty
      expect(SalaryHistory.where.not(variable_pay_amount: nil).or(SalaryHistory.where.not(rsu_amount: nil))).to be_empty
      expect(Employee.joins(:salary_histories).distinct.count).to eq(20)
      expect(SalaryHistory.distinct.pluck(:reason)).to eq([ "joining" ])
    end

    it "keeps raises exact, to 2 decimals, never rounded to a whole unit" do
      raises = built[1].select { |l| l[:review_cycle_id] }
      expect(raises.all? { |l| (l[:annual_salary] * 100) % 1 == 0 }).to be(true)
      expect(raises.count { |l| l[:annual_salary] % 1000 != 0 }).to be_positive
    end
  end

  describe "writing" do
    it "replaces existing people with rows that pass every model check" do
      create(:employee, email: "old@acme.example")

      result = generator(count: 150).write!

      expect(result[:employees]).to eq(150)
      expect(Employee.exists?(email: "old@acme.example")).to be(false)
      expect(Employee.minimum(:id)).to eq(1)
      expect(Employee.includes(:country).all?(&:valid?)).to be(true)
      expect(SalaryHistory.includes(:employee, :country, :job_title).all?(&:valid?)).to be(true)
      expect(CurrentSalary.count).to eq(150)
      expect(Employee.where.not(last_working_day: nil).count).to be_positive
      expect(ReviewCycle.count).to eq(15)
      expect(PerformanceReview.includes(:rating_level).all?(&:valid?)).to be(true)
      expect(SalaryHistory.where.not(review_cycle_id: nil).count).to be_positive
    end

    it "can reseed over existing salary history, and keeps it append-only afterwards" do
      generator(count: 150).write!
      generator(count: 150).write!

      expect { in_savepoint { SalaryHistory.update_all(note: "x") } }.to raise_error(ActiveRecord::StatementInvalid, /cannot be changed/)
    end

    it "gives each raised cycle the rule set behind its raises, and the draft cycle none" do
      generator(count: 150).write!

      raised = ReviewCycle.where(status: "raised")
      expect(RaiseRuleBatch.distinct.pluck(:review_cycle_id)).to match_array(raised.pluck(:id))
      expect(RaiseRule.where(review_cycle: raised.first).count).to eq(240)
      expect(RaiseRule.joins(:rating_level).where(rating_levels: { score: 9 })
                      .distinct.pluck(:raise_percent, :promotion_extra_percent, :rsu_amount, :variable_pay_amount))
        .to eq([ [ 14, 5, 0, 0 ] ])
      top = RaiseRule.joins(:rating_level, :country).where(rating_levels: { score: 10 }, review_cycle: raised.first)
      expect(top.distinct.pluck("countries.code", :raise_percent, :rsu_amount, :variable_pay_amount))
        .to contain_exactly([ "IN", 18, 200_000, 500_000 ], [ "US", 18, 10_000, 8_000 ], [ "GB", 18, 7_000, 6_000 ],
                            [ "DE", 18, 8_000, 7_000 ], [ "CA", 18, 12_000, 10_000 ], [ "SG", 18, 12_000, 10_000 ])
      expect(RaiseRuleLine.where(kind: "default").count).to eq(raised.count * 5)
      expect(RaiseRuleLine.where(kind: "exception").count).to eq(raised.count * 6)
      expect(RaiseRuleBatch.where(review_cycle: ReviewCycle.find_by!(status: "draft"))).to be_empty
    end

    it "wipes rule sets added since, and keeps them and the reviews append-only afterwards" do
      generator(count: 150).write!
      cycle = ReviewCycle.find_by!(status: "draft")
      default = RatingLevel.by_score.map do |level|
        { rating_level_id: level.id, raise_percent: 5, promotion_extra_percent: level.promotion_allowed? ? 5 : nil }
      end
      expect(RaiseRuleSet.new(review_cycle: cycle, user: User.first, default:, exceptions: []).save).to be(true)

      generator(count: 150).write!

      expect(RaiseRuleBatch.where(review_cycle: ReviewCycle.find_by!(status: "draft"))).to be_empty
      expect { in_savepoint { PerformanceReview.delete_all } }.to raise_error(ActiveRecord::StatementInvalid, /cannot be deleted/)
      expect { in_savepoint { RaiseRule.delete_all } }.to raise_error(ActiveRecord::StatementInvalid, /cannot be deleted/)
    end
  end
end
