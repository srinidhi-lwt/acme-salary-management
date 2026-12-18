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
    let(:lines_by_employee) { built.last.group_by { |line| line[:employee_id] } }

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

    it "records each exit by one of the HR team, within 60 days before the last working day" do
      exits = employees.select { |e| e[:exited_on] }
      expect(exits).not_to be_empty
      exits.each do |employee|
        expect(User.pluck(:id)).to include(employee[:exit_recorded_by_id])
        expect(employee[:exit_recorded_on]).to be_between(employee[:exited_on] - 60, employee[:exited_on])
      end
      expect(employees.reject { |e| e[:exited_on] }.map { |e| e.values_at(:exit_recorded_by_id, :exit_recorded_on) }.uniq).to eq([ [ nil, nil ] ])
    end

    it "spreads the lines across the HR team; whoever records a line is who replaced the one before" do
      expect(built.last.map { |l| l[:recorded_by_id] }.uniq).to match_array(User.pluck(:id))
      lines_by_employee.each_value do |lines|
        expect(lines.last[:edited_by_id]).to be_nil
        lines.each_cons(2) { |older, newer| expect(older[:edited_by_id]).to eq(newer[:recorded_by_id]) }
      end
    end

    it "marks exactly one line current per person, and closes each older line on the next line's date" do
      lines_by_employee.each_value do |lines|
        expect(lines.count { |l| l[:is_current] }).to eq(1)
        expect(lines.last[:is_current]).to be(true)
        lines.each_cons(2) do |older, newer|
          expect(older[:edited_on]).to eq(newer[:added_on])
          expect(newer[:added_on]).to be >= older[:added_on]
        end
      end
    end

    it "never adds a line after someone has left" do
      employees.select { |e| e[:exited_on] }.each do |employee|
        expect(lines_by_employee.fetch(employee[:id]).map { |l| l[:added_on] }).to all(be <= employee[:exited_on])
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

  describe "writing" do
    it "replaces existing people with rows that pass every model check" do
      create(:employee, email: "old@acme.example")

      result = generator(count: 150).write!

      expect(result[:employees]).to eq(150)
      expect(Employee.exists?(email: "old@acme.example")).to be(false)
      expect(Employee.minimum(:id)).to eq(1)
      expect(Employee.includes(:country).all?(&:valid?)).to be(true)
      expect(SalaryHistory.includes(:employee, :country, :job_title).all?(&:valid?)).to be(true)
      expect(SalaryHistory.current.count).to eq(150)
      expect(ExitEvent.count).to eq(Employee.exited(Date.new(2099, 1, 1)).count)
      expect(ExitEvent.includes(:employee, :recorded_by).all?(&:valid?)).to be(true)
    end

    it "can reseed over existing exit events, and keeps them append-only afterwards" do
      generator(count: 150).write!
      generator(count: 150).write!

      expect(ExitEvent.count).to be_positive
      expect { ExitEvent.update_all(note: "x") }.to raise_error(ActiveRecord::StatementInvalid, /cannot be changed/)
    end
  end
end
