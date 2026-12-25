require "rails_helper"

RSpec.describe SalaryChange do
  let(:engineering) { create(:department, name: "Engineering") }
  let(:engineer) { create(:job_title, title: "Software Engineer", department: engineering, level: 1) }
  let(:senior) { create(:job_title, title: "Senior Software Engineer", department: engineering, level: 2) }
  let(:employee) { create(:employee, joined_on: Date.new(2022, 4, 1)) }
  let(:hr) { create(:user) }

  # Most examples record spring 2023 changes, so "today" is then.
  def record(today: Date.new(2023, 4, 18), **attributes)
    change = described_class.new(employee:, recorded_by: hr, **attributes)
    change.today = today
    change.save
    change
  end

  def hire(salary: 1_000_000)
    record(reason: "joining", job_title: engineer, annual_salary: salary, added_on: employee.joined_on)
  end

  describe "joining" do
    it "adds the first line, with the country and currency of the employee" do
      change = hire

      expect(change.errors).to be_empty
      expect(change.line).to have_attributes(annual_salary: 1_000_000, currency: "INR", country: employee.country, job_title: engineer)
      expect(employee.reload.current_salary.id).to eq(change.line.id)
    end

    it "must be on the joining date" do
      change = record(reason: "joining", job_title: engineer, annual_salary: 1_000_000, added_on: Date.new(2022, 5, 1))

      expect(change.errors[:added_on]).to include("must be the joining date")
    end

    it "can only happen once" do
      hire

      expect(hire.errors[:reason]).to include("joining can only be the first salary")
    end
  end

  describe "a change after joining" do
    before { hire }

    it "only adds the new line, which becomes today's salary; the old line is untouched" do
      old = employee.salary_histories.first
      change = record(reason: "annual_raise", annual_salary: 1_100_000, added_on: Date.new(2023, 4, 1))

      expect(change.errors).to be_empty
      expect(employee.salary_histories.reload.map(&:annual_salary)).to eq([ 1_000_000, 1_100_000 ])
      expect(old.reload.attributes).to eq(old.attributes)
      expect(employee.reload.current_salary).to have_attributes(annual_salary: 1_100_000, job_title: engineer)
    end

    it "notes who recorded the new line" do
      sara = create(:user, name: "Sara Lim", email: "sara.lim@acme.example", role: "Payroll Officer")
      change = described_class.new(employee:, recorded_by: sara, reason: "annual_raise",
                                   annual_salary: 1_100_000, added_on: Date.new(2023, 4, 1))
      change.today = Date.new(2023, 4, 18)

      expect(change.save).to be(true)
      old, new = employee.salary_histories.reload.to_a
      expect(old).to have_attributes(recorded_by: hr)
      expect(new).to have_attributes(recorded_by: sara)
    end

    it "is refused without knowing who is recording it" do
      change = described_class.new(employee:, reason: "annual_raise", annual_salary: 1_100_000, added_on: Date.new(2023, 4, 1))

      expect(change.save).to be(false)
      expect(change.errors[:recorded_by]).to include("can't be blank")
    end

    it "keeps the job title unless it is a promotion or a correction" do
      change = record(reason: "annual_raise", annual_salary: 1_100_000, added_on: Date.new(2023, 4, 1), job_title: senior)

      expect(change.errors[:job_title]).to include("can only change with a promotion or a correction")
    end

    it "requires a raise to increase the salary" do
      change = record(reason: "annual_raise", annual_salary: 900_000, added_on: Date.new(2023, 4, 1))

      expect(change.errors[:annual_salary]).to include("must be more than the current salary")
    end

    it "can't be dated before the current salary" do
      change = record(reason: "annual_raise", annual_salary: 1_100_000, added_on: Date.new(2022, 1, 1))

      expect(change.errors[:added_on]).to include("can't be before the current salary's date")
    end

    it "saves nothing when a rule fails" do
      expect {
        record(reason: "annual_raise", annual_salary: 900_000, added_on: Date.new(2023, 4, 1))
      }.not_to change { CurrentSalary.where(employee:).pick(:annual_salary) }.from(1_000_000)
    end

    it "is refused once a last working day is known, even during the notice period" do
      employee.update_columns(last_working_day: Date.current + 30)

      change = record(reason: "annual_raise", annual_salary: 1_100_000, added_on: Date.new(2023, 4, 1))

      expect(change.errors[:base].first).to match(/only a correction/)
    end

    it "still lets a correction fix a typo after the person has left" do
      employee.update_columns(last_working_day: Date.new(2023, 6, 30))

      change = record(reason: "correction", annual_salary: 1_050_000, added_on: Date.new(2023, 4, 1), note: "Typo")

      expect(change.errors).to be_empty
    end
  end

  describe "promotion" do
    before { hire }

    it "needs a more senior job title and a higher salary" do
      change = record(reason: "promotion", job_title: senior, annual_salary: 1_300_000, added_on: Date.new(2023, 4, 1))

      expect(change.errors).to be_empty
      expect(employee.reload.current_salary.job_title).to eq(senior)
    end

    it "is refused without a new, more senior title: that is just a raise" do
      change = record(reason: "promotion", job_title: engineer, annual_salary: 1_400_000, added_on: Date.new(2023, 4, 1))

      expect(change.errors[:job_title]).to include("must be more senior for a promotion")
    end

    it "stays in the same department" do
      finance_head = create(:job_title, title: "Finance Head", department: create(:department, name: "Finance"), level: 3)
      change = record(reason: "promotion", job_title: finance_head, annual_salary: 1_300_000, added_on: Date.new(2023, 4, 1))

      expect(change.errors[:job_title]).to include("must be in the same department for a promotion")
    end
  end

  describe "the 30% limit" do
    before { hire } # 10,00,000

    it "lets a raise or promotion be up to 30% more, and no more" do
      expect(record(reason: "annual_raise", annual_salary: 1_300_001, added_on: Date.new(2023, 4, 1)).errors[:annual_salary])
        .to include("can be at most 30% more than the current salary: up to INR 1,300,000")
      expect(record(reason: "annual_raise", annual_salary: 1_300_000, added_on: Date.new(2023, 4, 1)).errors).to be_empty
    end

    it "lets only a correction bring pay down, within 30%" do
      expect(record(reason: "annual_raise", annual_salary: 900_000, added_on: Date.new(2023, 4, 1)).errors[:annual_salary])
        .to include("must be more than the current salary")
      expect(record(reason: "correction", annual_salary: 699_999, added_on: Date.new(2023, 4, 1), note: "Typo").errors[:annual_salary])
        .to include("must be within 30% of the current salary: INR 700,000 to INR 1,300,000")
      expect(record(reason: "correction", annual_salary: 700_000, added_on: Date.new(2023, 4, 1), note: "Typo").errors).to be_empty
    end
  end

  describe "the 30% limit over 12 months" do
    before { hire } # 10,00,000

    def raise_to(pay, on, reason: "annual_raise", **rest)
      record(today: on, reason:, annual_salary: pay, added_on: on, **rest).errors[:annual_salary]
    end

    it "adds up the raises recorded by hand, however they are split" do
      expect(raise_to(1_200_000, Date.new(2023, 4, 1))).to be_empty
      expect(raise_to(1_300_001, Date.new(2023, 6, 1)))
        .to include("can be at most INR 1,300,000: raises in the last 12 months can add up to 30%")
      expect(raise_to(1_300_000, Date.new(2023, 6, 1))).to be_empty
      expect(raise_to(1_300_001, Date.new(2023, 6, 1)))
        .to include("can't go up from then: raises in the last 12 months already add up to 30%")
    end

    it "starts afresh 12 months after a raise" do
      raise_to(1_300_000, Date.new(2023, 4, 1))

      expect(raise_to(1_400_000, Date.new(2024, 3, 1))).not_to be_empty
      expect(raise_to(1_690_000, Date.new(2024, 4, 1))).to be_empty
    end

    it "doesn't count an appraisal cycle's raise" do
      create(:salary_history, employee:, job_title: engineer, annual_salary: 1_200_000, added_on: Date.new(2023, 4, 1),
                              reason: "annual_raise", review_cycle: create(:review_cycle, :raised))

      expect(raise_to(1_560_000, Date.new(2023, 5, 1))).to be_empty
    end

    it "counts a raise as corrected" do
      raise_to(1_300_000, Date.new(2023, 4, 1))
      raise_to(1_100_000, Date.new(2023, 4, 1), reason: "correction", note: "Meant 11,00,000")

      expect(raise_to(1_300_001, Date.new(2023, 5, 1))).not_to be_empty
      expect(raise_to(1_300_000, Date.new(2023, 5, 1))).to be_empty
    end

    it "tells the form the most for each month" do
      raise_to(1_300_000, Date.new(2023, 4, 1))

      most = described_class.highest_by_month(employee, today: Date.new(2024, 3, 10))
      expect(most.slice(Date.new(2024, 3, 1), Date.new(2024, 4, 1)).values).to eq([ 1_300_000, 1_690_000 ])
    end
  end

  describe "when it applies from" do
    before { hire }

    def raise_on(day, today: Date.new(2026, 12, 18))
      described_class.new(employee:, recorded_by: hr, reason: "annual_raise", annual_salary: 1_100_000, added_on: day)
                     .tap { |c| c.today = today }.tap(&:save)
    end

    it "is always the 1st of a month" do
      expect(raise_on(Date.new(2023, 4, 3)).errors[:added_on]).to include("must be the 1st of a month")
    end

    it "is at most 2 months back and 3 months ahead" do
      expect(raise_on(Date.new(2026, 9, 1)).errors[:added_on]).to include("can be at most 2 months back")
      expect(raise_on(Date.new(2027, 4, 1)).errors[:added_on]).to include("can be at most 3 months ahead")
      expect(raise_on(Date.new(2026, 10, 1)).errors).to be_empty
    end

    it "can be ahead: the new line is upcoming, and today's salary stays the line before it" do
      change = described_class.new(employee:, recorded_by: hr, reason: "annual_raise", annual_salary: 1_100_000,
                                   added_on: Date.current.beginning_of_month.next_month)

      expect(change.save).to be(true)
      expect(employee.salary_histories.reload.last).to eq(change.line)
      expect(employee.reload.current_salary.annual_salary).to eq(1_000_000)
    end

    it "offers the 1st of each month from 2 back to 3 ahead, newest first" do
      expect(described_class.months_for(employee, today: Date.new(2026, 12, 18))).to eq(
        [ Date.new(2027, 3, 1), Date.new(2027, 2, 1), Date.new(2027, 1, 1), Date.new(2026, 12, 1), Date.new(2026, 11, 1), Date.new(2026, 10, 1) ]
      )
    end

    it "offers nothing before the latest line" do
      expect(described_class.months_for(employee, today: Date.new(2022, 5, 18)))
        .to eq([ Date.new(2022, 8, 1), Date.new(2022, 7, 1), Date.new(2022, 6, 1), Date.new(2022, 5, 1), Date.new(2022, 4, 1) ])
    end

    it "starts from the next month when the latest line is not on the 1st" do
      late_joiner = create(:employee, joined_on: Date.new(2026, 9, 12))
      create(:salary_history, employee: late_joiner, job_title: engineer, added_on: Date.new(2026, 9, 12))

      expect(described_class.months_for(late_joiner, today: Date.new(2026, 11, 18)).last).to eq(Date.new(2026, 10, 1))
    end
  end

  describe "while a change is upcoming" do
    before do
      hire
      record(reason: "annual_raise", annual_salary: 1_100_000, added_on: Date.new(2023, 6, 1))
    end

    it "offers only a correction to it, from its month" do
      expect(described_class.reasons_for(employee, today: Date.new(2023, 4, 18))).to eq(%w[correction])
      expect(described_class.months_for(employee, today: Date.new(2023, 4, 18))).to eq([ Date.new(2023, 6, 1) ])
    end

    it "refuses another raise" do
      change = record(reason: "annual_raise", annual_salary: 1_200_000, added_on: Date.new(2023, 7, 1))

      expect(change.errors[:base]).to include(a_string_matching(/already has a change from 1 Jun 2023 coming up/))
    end

    it "lets a correction fix it, from the same month, within 30% of it" do
      expect(record(reason: "correction", annual_salary: 1_150_000, added_on: Date.new(2023, 7, 1), note: "Typo").errors[:added_on])
        .to include("must be 1 Jun 2023, to correct the change coming up then")

      fix = record(reason: "correction", annual_salary: 1_050_000, added_on: Date.new(2023, 6, 1), note: "Typed 11 instead of 10.5")
      expect(fix.errors).to be_empty
      expect(employee.salary_histories.reload.map(&:annual_salary)).to eq([ 1_000_000, 1_100_000, 1_050_000 ])
    end
  end

  describe "correction" do
    before { hire }

    it "needs a note" do
      change = record(reason: "correction", annual_salary: 1_200_000, added_on: Date.new(2023, 1, 1))

      expect(change.errors[:note]).to include("is needed for an adjustment or a correction")
    end

    it "is the reason to use now: adjustment is no longer offered" do
      change = record(reason: "adjustment", annual_salary: 1_200_000, added_on: Date.new(2023, 1, 1), note: "Retention")

      expect(change.errors[:reason]).to include("adjustment is no longer used: record a correction instead")
    end

    it "lets a correction fix a salary that was typed wrong, keeping the wrong line visible" do
      record(reason: "annual_raise", annual_salary: 1_100_000, added_on: Date.new(2023, 4, 1))
      record(reason: "correction", annual_salary: 1_150_000, added_on: Date.new(2023, 4, 1), note: "Typed 11,00,000 instead of 11,50,000")

      expect(employee.salary_histories.reload.map(&:annual_salary)).to eq([ 1_000_000, 1_100_000, 1_150_000 ])
      expect(employee.reload.current_salary.reason).to eq("correction")
    end
  end
end
