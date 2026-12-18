# Builds realistic sample employees with full salary histories, for
# development and the demo. The same seed and date always give the same
# people and numbers.
#
# Engineers run this often, so it is built for speed: every row is
# prepared in memory and written with a few bulk inserts inside one
# transaction, instead of 60,000 separate saves.
module SampleData
  NAMES_DIR = Rails.root.join("db/seed_data")

  # Share of employees per country and department (out of 100).
  COUNTRY_WEIGHTS = { "IN" => 42, "US" => 23, "GB" => 12, "DE" => 10, "CA" => 7, "SG" => 6 }.freeze
  DEPARTMENT_WEIGHTS = {
    "Engineering" => 40, "Sales" => 15, "Operations" => 11, "Product" => 8,
    "Marketing" => 8, "Finance" => 7, "Design" => 6, "People" => 5
  }.freeze
  # Most people join at the first levels; few join as directors or heads.
  STARTING_LEVEL_WEIGHTS = { 1 => 60, 2 => 25, 3 => 10, 4 => 4, 5 => 1 }.freeze

  # Typical yearly salary at level 1, in local currency.
  LEVEL_ONE_SALARY = {
    "IN" => 800_000, "US" => 95_000, "GB" => 48_000, "DE" => 55_000, "CA" => 70_000, "SG" => 65_000
  }.freeze
  LEVEL_MULTIPLIER = { 1 => 1.0, 2 => 1.45, 3 => 2.0, 4 => 2.7, 5 => 3.6 }.freeze
  DEPARTMENT_FACTOR = {
    "Engineering" => 1.0, "Product" => 1.05, "Design" => 0.92, "Sales" => 0.85,
    "Marketing" => 0.85, "Operations" => 0.75, "People" => 0.8, "Finance" => 0.9
  }.freeze
  ROUND_TO = Hash.new(1_000).merge("IN" => 10_000).freeze

  FIRST_HIRING_YEAR = 2012
  CONTRACTOR_SHARE = 0.12
  EXIT_SHARE = 0.12
  PROMOTION_CHANCE = 0.22
  YEARS_BETWEEN_PROMOTIONS = 2
  ADJUSTMENT_CHANCE = 0.03
  CORRECTION_CHANCE = 0.01
  ADJUSTMENT_NOTES = [
    "Matched a competing offer",
    "Brought in line with peers in the same role",
    "Retention: critical to a key project",
    "Market rate for the role went up"
  ].freeze

  BATCH_SIZE = 5_000

  def self.generate!(count: 10_000, as_of: Date.current, seed: 42)
    Generator.new(count:, as_of:, random: Random.new(seed)).write!
  end

  class Generator
    attr_reader :count, :as_of

    def initialize(count:, as_of:, random:)
      @count = count
      @as_of = as_of
      @random = random
      @first_names = read_names("first_names.txt")
      @last_names = read_names("last_names.txt")
      @countries = Country.all.index_by(&:code)
      @job_titles = JobTitle.includes(:department).to_h { |t| [ [ t.department.name, t.level ], t ] }
      @max_level = @job_titles.keys.group_by(&:first).transform_values { |keys| keys.map(&:last).max }
      @recorder_ids = User.order(:id).pluck(:id).presence or raise "Load the users first: ReferenceData.load!"
      # Who recorded each line has its own random sequence, so adding the
      # audit trail left every person, date and salary exactly as before.
      @recorder_random = Random.new(random.seed + 1)
      @exit_random = Random.new(random.seed + 2)
    end

    # Prepares every row in memory: [employee rows, salary history rows].
    def build
      used_emails = Hash.new(0)
      employees = []
      lines = []

      (1..count).each do |id|
        employee = build_employee(id, used_emails)
        employees << employee
        lines.concat(build_history(employee))
      end

      [ employees, lines ]
    end

    # Replaces all employees and salary history with freshly built ones.
    def write!
      employees, lines = build

      exits = exit_events(employees)

      ActiveRecord::Base.transaction do
        # A full reseed is the one time exit events are wiped.
        ExitEvent.without_guard { ExitEvent.delete_all }
        SalaryHistory.delete_all
        Employee.delete_all
        reset_id_sequence
        employees.map { |e| e.except(*EXIT_KEYS) }.each_slice(BATCH_SIZE) { |batch| Employee.insert_all!(batch) }
        lines.each_slice(BATCH_SIZE) { |batch| SalaryHistory.insert_all!(batch) }
        ExitEvent.insert_all!(exits) if exits.any?
      end

      { employees: employees.size, salary_lines: lines.size }
    end

    private

    def read_names(file)
      File.readlines(NAMES_DIR.join(file), chomp: true).map(&:strip).reject(&:empty?)
    end

    def build_employee(id, used_emails)
      first = @first_names.sample(random: @random)
      last = @last_names.sample(random: @random)
      joined_on = pick_joining_date
      exited_on = pick_exit_date(joined_on)

      {
        id:,
        full_name: "#{first} #{last}",
        email: unique_email(first, last, used_emails),
        country_id: @countries.fetch(weighted(COUNTRY_WEIGHTS)).id,
        employment_type: @random.rand < CONTRACTOR_SHARE ? "contractor" : "full_time",
        joined_on:,
        exited_on:,
        **exit_audit(joined_on, exited_on)
      }
    end

    # HR records an exit during the notice period (up to 60 days before the
    # last working day), never before the person joined.
    # Kept on each built person for the history and the tests; written as
    # one recorded exit event each.
    EXIT_KEYS = %i[exited_on exit_recorded_by_id exit_recorded_on].freeze

    def exit_events(employees)
      employees.select { |e| e[:exited_on] }.map do |e|
        { employee_id: e[:id], kind: "recorded", last_working_day: e[:exited_on], let_go: false,
          recorded_by_id: e[:exit_recorded_by_id], recorded_on: e[:exit_recorded_on], created_at: Time.current }
      end
    end

    def exit_audit(joined_on, exited_on)
      return { exit_recorded_by_id: nil, exit_recorded_on: nil } unless exited_on

      {
        exit_recorded_by_id: @recorder_ids.sample(random: @exit_random),
        exit_recorded_on: [ exited_on - @exit_random.rand(0..60), joined_on ].max
      }
    end

    def unique_email(first, last, used_emails)
      base = "#{first}.#{last}".unicode_normalize(:nfkd).gsub(/[^\x00-\x7F]/, "").downcase.gsub(/[^a-z.]/, "")
      used_emails[base] += 1
      suffix = used_emails[base] == 1 ? "" : used_emails[base].to_s
      "#{base}#{suffix}@acme.example"
    end

    # The company has grown, so later years see more hiring.
    def pick_joining_date
      years = (FIRST_HIRING_YEAR..as_of.year).to_a
      year = weighted(years.each_with_index.to_h { |y, i| [ y, (i + 1)**1.6 ] })
      first_day = Date.new(year, 1, 1)
      last_day = [ Date.new(year, 12, 31), as_of - 30 ].min
      first_day + @random.rand(0..[ (last_day - first_day).to_i, 0 ].max)
    end

    def pick_exit_date(joined_on)
      earliest = joined_on + 180
      return nil if earliest >= as_of || @random.rand >= EXIT_SHARE

      earliest + @random.rand(0..(as_of - earliest).to_i)
    end

    # Joining line, then a yearly review every 1 April (raise or promotion),
    # with the occasional mid-year adjustment and a rare typing mistake that
    # is fixed by a correction two days later.
    def build_history(employee)
      country = @countries.values.find { |c| c.id == employee[:country_id] }
      department = weighted(DEPARTMENT_WEIGHTS)
      level = [ weighted(STARTING_LEVEL_WEIGHTS), @max_level.fetch(department) ].min
      salary = band(country.code, department, level)
      contractor = employee[:employment_type] == "contractor"
      last_day = employee[:exited_on] || as_of
      last_promotion = employee[:joined_on]

      events = [ [ employee[:joined_on], "joining", level, salary, nil ] ]
      review = first_review(employee[:joined_on])

      while review <= last_day
        if !contractor && level < @max_level.fetch(department) &&
           review >= last_promotion.next_year(YEARS_BETWEEN_PROMOTIONS) && @random.rand < PROMOTION_CHANCE
          level += 1
          salary = round(salary * @random.rand(1.15..1.28), country.code)
          events << [ review, "promotion", level, salary, nil ]
          last_promotion = review
        else
          new_salary = round(salary * @random.rand(1.03..1.11), country.code)
          new_salary = salary + ROUND_TO[country.code] if new_salary <= salary
          if @random.rand < CORRECTION_CHANCE && review + 2 <= last_day
            events << [ review, "annual_raise", level, new_salary * 10, nil ]
            events << [ review + 2, "correction", level, new_salary,
                        "Fixes the #{review.strftime('%-d %b %Y')} raise: an extra zero was typed" ]
          else
            events << [ review, "annual_raise", level, new_salary, nil ]
          end
          salary = new_salary
        end

        adjustment_day = review >> 6
        if @random.rand < ADJUSTMENT_CHANCE && adjustment_day <= last_day
          salary = round(salary * @random.rand(1.06..1.15), country.code)
          events << [ adjustment_day, "adjustment", level, salary, ADJUSTMENT_NOTES.sample(random: @random) ]
        end

        review = review.next_year
      end

      to_lines(employee, country, department, events)
    end

    def first_review(joined_on)
      review = Date.new(joined_on.year, 4, 1)
      review = review.next_year while review < joined_on >> 6
      review
    end

    def to_lines(employee, country, department, events)
      recorders = events.map { @recorder_ids.sample(random: @recorder_random) }

      events.each_with_index.map do |(added_on, reason, level, salary, note), i|
        next_event = events[i + 1]
        {
          employee_id: employee[:id],
          country_id: country.id,
          job_title_id: @job_titles.fetch([ department, level ]).id,
          annual_salary: salary,
          currency: country.currency,
          added_on:,
          edited_on: next_event&.first,
          is_current: next_event.nil?,
          recorded_by_id: recorders[i],
          # Whoever recorded the next line is who replaced this one.
          edited_by_id: next_event && recorders[i + 1],
          reason:,
          note:
        }
      end
    end

    def band(country_code, department, level)
      typical = LEVEL_ONE_SALARY.fetch(country_code) * LEVEL_MULTIPLIER.fetch(level) * DEPARTMENT_FACTOR.fetch(department)
      round(typical * @random.rand(0.88..1.12), country_code)
    end

    def round(amount, country_code)
      step = ROUND_TO[country_code]
      ((amount / step).round * step).to_i
    end

    def weighted(weights)
      target = @random.rand * weights.values.sum
      weights.each { |key, weight| return key if (target -= weight) <= 0 }
      weights.keys.last
    end

    # Codes start again from ACM-00001 after a full reseed.
    def reset_id_sequence
      ActiveRecord::Base.connection.execute(
        "DELETE FROM sqlite_sequence WHERE name IN ('employees', 'salary_histories', 'exit_events')"
      )
    end
  end
end
