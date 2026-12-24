require "rails_helper"

RSpec.describe SalaryHistory do
  it "is valid with the factory defaults" do
    expect(build(:salary_history)).to be_valid
  end

  it "needs a positive yearly salary, exact to 2 decimals at most" do
    expect(build(:salary_history, annual_salary: 0)).not_to be_valid
    expect(build(:salary_history, annual_salary: 1500.555)).not_to be_valid
    expect(build(:salary_history, annual_salary: 1500.55)).to be_valid
  end

  it "only accepts the five reasons" do
    expect(build(:salary_history, reason: "bonus")).not_to be_valid
  end

  it "needs a note for an adjustment or a correction" do
    line = build(:salary_history, reason: "adjustment", note: "")

    expect(line).not_to be_valid
    expect(line.errors[:note]).to include("is needed for an adjustment or a correction")
    expect(build(:salary_history, reason: "correction", note: "A zero was missing")).to be_valid
  end

  describe "variable pay and RSUs" do
    let(:cycle) { create(:review_cycle) }

    it "variable pay can sit on a joining line or a cycle line; RSUs only on a cycle line" do
      expect(build(:salary_history, reason: "joining", variable_pay_amount: 100_000)).to be_valid
      expect(build(:salary_history, reason: "annual_raise", review_cycle: cycle, variable_pay_amount: 100_000,
                                    rsu_amount: 50_000)).to be_valid
      joining_rsu = build(:salary_history, reason: "joining", rsu_amount: 50_000)
      expect(joining_rsu).not_to be_valid
      expect(joining_rsu.errors[:rsu_amount]).to include("can only be on an appraisal cycle line")
    end

    it "is refused on any other line, by the model and by the database" do
      line = build(:salary_history, reason: "correction", note: "A zero was missing", variable_pay_amount: 100_000)

      expect(line).not_to be_valid
      expect(line.errors[:variable_pay_amount]).to include("can only be on a joining line or an appraisal cycle line")
      expect { line.save!(validate: false) }.to raise_error(ActiveRecord::StatementInvalid, /variable_pay_on_joining_or_year_end/)
      rsu = build(:salary_history, reason: "joining", rsu_amount: 1_000)
      expect { rsu.save!(validate: false) }.to raise_error(ActiveRecord::StatementInvalid, /rsu_on_year_end/)
    end

    it "is a positive amount, to 2 decimals at most; empty means none" do
      expect(build(:salary_history, variable_pay_amount: 0)).not_to be_valid
      expect(build(:salary_history, reason: "joining", variable_pay_amount: 10.555)).not_to be_valid
      expect(build(:salary_history, reason: "joining", variable_pay_amount: 10.55)).to be_valid
      expect(build(:salary_history, review_cycle: cycle, rsu_amount: 0)).not_to be_valid
      expect(build(:salary_history, review_cycle: cycle, rsu_amount: 10.555)).not_to be_valid
      expect(build(:salary_history, variable_pay_amount: nil, rsu_amount: nil)).to be_valid
    end
  end

  describe "only ever added" do
    let(:line) { create(:salary_history) }

    it "refuses any change after saving" do
      expect { line.update(annual_salary: 9_999_999) }.to raise_error(ActiveRecord::ReadOnlyRecord)
      expect(line.reload.annual_salary).to eq(1_200_000)
    end

    it "cannot be deleted" do
      expect { line.destroy }.to raise_error(ActiveRecord::ReadOnlyRecord)
      expect(described_class.exists?(line.id)).to be(true)
    end
  end

  describe "today's salary" do
    let(:employee) { create(:employee) }
    let(:title) { create(:job_title) }

    def add(added_on, salary)
      create(:salary_history, employee:, job_title: title, added_on:, annual_salary: salary)
    end

    it "is the person's latest line, worked out rather than stored" do
      add(Date.new(2022, 4, 1), 1_000_000)
      latest = add(Date.new(2023, 4, 1), 1_100_000)

      expect(employee.reload.current_salary).to have_attributes(id: latest.id, annual_salary: 1_100_000)
    end

    it "is the last one saved when two lines share a date" do
      add(Date.new(2023, 4, 1), 1_100_000)
      correction = add(Date.new(2023, 4, 1), 1_150_000)

      expect(employee.reload.current_salary.id).to eq(correction.id)
    end
  end

  describe "audit trail" do
    it "needs who recorded the line" do
      expect(build(:salary_history, recorded_by: nil)).not_to be_valid
    end
  end

  describe "database guarantees" do
    let(:line) { create(:salary_history, added_on: Date.new(2023, 4, 1)) }

    it "refuses any change, even from outside the app" do
      expect {
        described_class.where(id: line.id).update_all(annual_salary: 9_999_999)
      }.to raise_error(ActiveRecord::StatementInvalid, /salary histories are only ever added: they cannot be changed/)
    end

    it "refuses any deletion, even from outside the app" do
      expect {
        described_class.where(id: line.id).delete_all
      }.to raise_error(ActiveRecord::StatementInvalid, /salary histories are only ever added: they cannot be deleted/)
    end

    it "refuses a line dated before the person's latest one, so the latest is always the last saved" do
      back_dated = build(:salary_history, employee: line.employee, job_title: line.job_title, added_on: Date.new(2023, 3, 31))

      expect { back_dated.save!(validate: false) }.to raise_error(ActiveRecord::StatementInvalid, /dated before the person's latest line/)
    end

    it "refuses a salary of zero even if model checks are skipped" do
      line = build(:salary_history, annual_salary: 0)

      expect { line.save!(validate: false) }.to raise_error(ActiveRecord::StatementInvalid, /annual_salary_positive/)
    end
  end
end
