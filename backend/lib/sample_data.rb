# Builds realistic sample employees with full salary histories, a review
# cycle for every April-to-March year, and each full-time person's rating
# in it, for development and the demo. The same seed and date always give the same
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
    "Marketing" => 8, "Finance" => 7, "Design" => 6, "HR" => 5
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
    "Marketing" => 0.85, "Operations" => 0.75, "HR" => 0.8, "Finance" => 0.9
  }.freeze
  ROUND_TO = Hash.new(1_000).merge("IN" => 10_000).freeze

  FIRST_HIRING_YEAR = 2012
  CONTRACTOR_SHARE = 0.12
  EXIT_SHARE = 0.12
  PROMOTION_CHANCE = 0.22
  YEARS_BETWEEN_PROMOTIONS = 2
  EXTRA_RAISE_CHANCE = 0.03
  CORRECTION_CHANCE = 0.01
  EXTRA_RAISE_NOTES = [
    "Matched a competing offer",
    "Brought in line with peers in the same role",
    "Retention: critical to a key project",
    "Market rate for the role went up"
  ].freeze

  # Ratings, as Performance management sends them. Only people rated 8 or
  # more can be promoted.
  RATING_WEIGHTS = { 6 => 12, 7 => 23, 8 => 38, 9 => 20, 10 => 7 }.freeze
  PROMOTED_RATING_WEIGHTS = { 8 => 45, 9 => 38, 10 => 17 }.freeze
  # What past rounds gave for each rating; a promotion adds 5 more. Rules
  # for these raised cycles are not seeded: HR adds rules from the app.
  PAST_RAISE_PERCENT = { 6 => 5, 7 => 7, 8 => 10, 9 => 14, 10 => 18 }.freeze
  PROMOTION_EXTRA_PERCENT = 5
  # Variable pay and RSUs past rounds gave the top rating: fixed amounts in
  # each country's money (one rule override per country). Variable pay is
  # paid once; RSUs are a grant added to what the person already holds.
  VARIABLE_PAY_RATING = 10
  PAST_VARIABLE_PAY = { "IN" => 500_000, "US" => 8_000, "GB" => 6_000, "DE" => 7_000, "CA" => 10_000,
                        "SG" => 10_000 }.freeze
  PAST_RSU = { "IN" => 200_000, "US" => 10_000, "GB" => 7_000, "DE" => 8_000, "CA" => 12_000, "SG" => 12_000 }.freeze
  # Someone whose last working day is this close after the raise date is
  # on notice then, and left out of the round.
  NOTICE_DAYS = 60

  BATCH_SIZE = 5_000
  # The full set keeps the review cycles from FY 2021–22 on; earlier years'
  # raises stay in the pay history as plain annual raises, with no cycle.
  ROUNDS_FROM = 2021

  # people: a fixed list of people (PlayPeople::LIST) instead of count
  # random ones. rounds_from: keep only the review cycles starting in this
  # year or later (see Generator#kept_cycles).
  # The default past rounds used, as a rule set's default rows (for
  # RaiseRuleSet): raise and promotion % per rating.
  def self.past_default
    RatingLevel.by_score.map do |level|
      { rating_level_id: level.id, raise_percent: PAST_RAISE_PERCENT.fetch(level.score),
        promotion_extra_percent: level.promotion_allowed? ? PROMOTION_EXTRA_PERCENT : nil }
    end
  end

  # The overrides past rounds used: variable pay and RSUs for the top rating,
  # one per country (for RaiseRuleSet).
  def self.past_overrides
    top = RatingLevel.find_by!(score: VARIABLE_PAY_RATING)
    Country.order(:id).map do |country|
      { rating_level_ids: [ top.id ], country_ids: [ country.id ], department_ids: [],
        variable_pay_amount: PAST_VARIABLE_PAY.fetch(country.code), rsu_amount: PAST_RSU.fetch(country.code) }
    end
  end

  def self.generate!(count: 10_000, as_of: Date.current, seed: 42, people: nil, rounds_from: nil, cycles: true)
    Generator.new(count: people&.size || count, as_of:, random: Random.new(seed), people:, rounds_from:, cycles:).write!
  end

  class Generator
    attr_reader :count, :as_of

    def initialize(count:, as_of:, random:, people: nil, rounds_from: nil, cycles: true)
      @count = count
      @people = people
      @rounds_from = rounds_from
      @with_cycles = cycles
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
      @rating_ids = RatingLevel.pluck(:score, :id).to_h.presence or raise "Load the rating levels first: ReferenceData.load!"
      @cycles = build_cycles
    end

    attr_reader :cycles

    # The cycles written: all, those starting in rounds_from or later, or
    # none (cycles: false), for HR to start from scratch. Pay still grows
    # every year; a yearly raise outside the kept cycles is a plain annual
    # raise, with no cycle, rating, variable pay or RSUs. From scratch, each
    # person keeps only their joining line: every later line is one HR
    # publishes.
    def kept_cycles
      return [] unless @with_cycles

      @rounds_from ? cycles.select { |c| c[:starts_on].year >= @rounds_from } : cycles
    end

    # Prepares every row in memory:
    # [employee rows, salary history rows, performance review rows].
    def build
      used_emails = Hash.new(0)
      employees = []
      lines = []
      reviews = []

      (1..count).each do |id|
        employee = build_employee(id, used_emails)
        employees << employee
        person_lines, person_reviews = build_history(employee)
        lines.concat(person_lines)
        reviews.concat(person_reviews)
      end

      kept = kept_cycles.map { |c| c[:id] }
      reviews.select! { |r| kept.include?(r[:review_cycle_id]) }
      lines.map! do |line|
        next line if line[:review_cycle_id].nil? || kept.include?(line[:review_cycle_id])

        line.merge(review_cycle_id: nil, variable_pay_amount: nil, rsu_amount: nil)
      end
      lines.select! { |line| line[:reason] == "joining" } unless @with_cycles
      [ employees, lines, reviews ]
    end

    # Replaces all employees, review cycles, ratings, raise rules and salary
    # history with freshly built ones.
    def write!
      employees, lines, reviews = build

      ActiveRecord::Base.transaction do
        # A full reseed is the one time these only-ever-added tables are wiped.
        RaiseRule.without_guard { RaiseRule.delete_all }
        RaiseRuleLine.without_guard { RaiseRuleLine.delete_all }
        RaiseRuleBatch.without_guard { RaiseRuleBatch.delete_all }
        PerformanceReview.without_guard { PerformanceReview.delete_all }
        SalaryHistory.without_guard { SalaryHistory.delete_all }
        Employee.delete_all
        ReviewCycle.delete_all
        # A rating the scale no longer has.
        RatingLevel.where.not(score: ReferenceData::RATING_LEVELS.map(&:first)).delete_all
        reset_id_sequences
        ReviewCycle.insert_all!(kept_cycles) if kept_cycles.any?
        employees.each_slice(BATCH_SIZE) { |batch| Employee.insert_all!(batch) }
        reviews.each_slice(BATCH_SIZE) { |batch| PerformanceReview.insert_all!(batch) }
        lines.each_slice(BATCH_SIZE) { |batch| SalaryHistory.insert_all!(batch) }
        batches, rule_lines, rules = build_past_rule_sets
        RaiseRuleBatch.insert_all!(batches) if batches.any?
        RaiseRuleLine.insert_all!(rule_lines) if rule_lines.any?
        rules.each_slice(BATCH_SIZE) { |batch| RaiseRule.insert_all!(batch) }
        # Rows came with their own ids: the next new row follows the last.
        reset_id_sequences
      end

      { employees: employees.size, salary_lines: lines.size, review_cycles: kept_cycles.size,
        performance_reviews: reviews.size, raise_rule_batches: kept_cycles.count { |c| c[:status] == "raised" } }
    end

    private

    def read_names(file)
      File.readlines(NAMES_DIR.join(file), chomp: true).map(&:strip).reject(&:empty?)
    end

    # The fixed person for this id, if the generator was given a list.
    def person(id) = @people&.fetch(id - 1)

    def build_employee(id, used_emails)
      return fixed_employee(id, person(id), used_emails) if person(id)

      first = @first_names.sample(random: @random)
      last = @last_names.sample(random: @random)
      joined_on = pick_joining_date
      # As sent by the Joining and Leaving system: empty while they stay.
      last_working_day = pick_exit_date(joined_on)

      {
        id:,
        full_name: "#{first} #{last}",
        email: unique_email(first, last, used_emails),
        country_id: @countries.fetch(weighted(COUNTRY_WEIGHTS)).id,
        employment_type: @random.rand < CONTRACTOR_SHARE ? "contractor" : "full_time",
        joined_on:,
        last_working_day:
      }
    end

    def fixed_employee(id, person, used_emails)
      first, last = person[:name].rpartition(" ").values_at(0, 2)
      {
        id:, full_name: person[:name], email: unique_email(first, last, used_emails),
        country_id: @countries.fetch(person[:country]).id,
        employment_type: person[:contractor] ? "contractor" : "full_time",
        joined_on: person[:joined_on], last_working_day: person[:last_working_day]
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
      last_day = [ Date.new(year, 12, 31), as_of ].min
      first_day + @random.rand(0..[ (last_day - first_day).to_i, 0 ].max)
    end

    def pick_exit_date(joined_on)
      earliest = joined_on + 180
      return nil if earliest >= as_of || @random.rand >= EXIT_SHARE

      earliest + @random.rand(0..(as_of - earliest).to_i)
    end

    # One cycle a year, April to March, from the first hiring year up to the
    # one running on as_of. Past cycles are raised (their raise applied on
    # 1 April after they end); the running one is a draft.
    def build_cycles
      running = as_of.month >= 4 ? as_of.year : as_of.year - 1
      (FIRST_HIRING_YEAR..running).each_with_index.map do |year, i|
        raise_on = Date.new(year + 1, 4, 1)
        created_at = Date.new(year, 4, 1).to_time.change(hour: 9)
        {
          id: i + 1,
          name: format("FY %<from>d–%<to>02d", from: year, to: (year + 1) % 100),
          starts_on: Date.new(year, 4, 1),
          ends_on: Date.new(year + 1, 3, 31),
          raise_effective_on: raise_on,
          status: raise_on <= as_of ? "raised" : "draft",
          created_by_id: @recorder_ids.first,
          created_at:,
          updated_at: created_at
        }
      end
    end

    # Ratings close on 15 March; the running cycle's are in already.
    def rated_on(cycle) = [ cycle[:ends_on] - 16, as_of ].min

    # The joining line, then each cycle in turn:
    #   - full-time people are rated, and promoted now and then (rated 8+);
    #   - in a raised cycle, the round gives them the raise for their rating
    #     on 1 April (half in their first year; none under 6 months or on
    #     notice), as a raise or promotion line linked to the cycle;
    #   - contractors are not in the round: their yearly renewal is an
    #     annual raise with no cycle;
    #   - now and then a mid-year raise to keep someone, and a rare typing
    #     mistake fixed two days later; both are corrections.
    # Returns [salary history rows, performance review rows].
    def build_history(employee)
      country = @countries.values.find { |c| c.id == employee[:country_id] }
      person = person(employee[:id])
      department = person ? person[:department] : weighted(DEPARTMENT_WEIGHTS)
      level = person ? person[:level] : [ weighted(STARTING_LEVEL_WEIGHTS), @max_level.fetch(department) ].min
      salary = person ? person[:salary] : band(country.code, department, level)
      contractor = employee[:employment_type] == "contractor"
      joined_on = employee[:joined_on]
      leaves_on = employee[:last_working_day]
      last_day = leaves_on || as_of
      last_promotion = joined_on

      events = [ [ joined_on, "joining", level, salary, nil, nil ] ]
      reviews = []

      cycles.each do |cycle|
        raise_on = cycle[:raise_effective_on]
        rated_on = rated_on(cycle)
        break if rated_on > last_day
        next if joined_on > rated_on

        raised = cycle[:status] == "raised" && raise_on <= last_day
        settled = raise_on >= joined_on >> 6
        on_notice = leaves_on && leaves_on < raise_on + NOTICE_DAYS

        if contractor
          if raised && settled
            new_salary = exact(salary * @random.rand(1.03..1.11))
            salary = add_raise(events, raise_on, level, salary, new_salary, country, last_day, nil, [])
          end
        else
          promoted = level < @max_level.fetch(department) && !on_notice &&
                     raise_on >= last_promotion.next_year(YEARS_BETWEEN_PROMOTIONS) && @random.rand < PROMOTION_CHANCE
          score = weighted(promoted ? PROMOTED_RATING_WEIGHTS : RATING_WEIGHTS)
          # A fixed person: their given rating in the running cycle; no
          # promotions before it.
          promoted, score = person[:promoted] || false, person[:rating] if person && cycle[:status] == "draft"
          promoted = false if person && cycle[:status] == "raised"
          reviews << {
            review_cycle_id: cycle[:id], employee_id: employee[:id], rating_level_id: @rating_ids.fetch(score),
            promoted:, rated_on:, created_at: rated_on.to_time.change(hour: 10)
          }

          if raised && settled && !on_notice
            percent = PAST_RAISE_PERCENT.fetch(score) + (promoted ? PROMOTION_EXTRA_PERCENT : 0)
            share = raise_on < joined_on.next_year ? 0.5 : 1
            percent *= share
            if percent.positive?
              extras = [ past_amount(PAST_VARIABLE_PAY, score, share, country.code), past_amount(PAST_RSU, score, share, country.code) ]
              new_salary = exact(salary * (100 + percent) / 100.0)
              if promoted
                new_salary = salary + ROUND_TO[country.code] if new_salary <= salary
                level += 1
                events << [ raise_on, "promotion", level, new_salary, nil, cycle[:id], *extras ]
                salary = new_salary
                last_promotion = raise_on
              else
                salary = add_raise(events, raise_on, level, salary, new_salary, country, last_day, cycle[:id], extras)
              end
            end
          end
        end

        extra_raise_day = raise_on >> 6
        if raised && settled && @random.rand < EXTRA_RAISE_CHANCE && extra_raise_day <= last_day
          salary = exact(salary * @random.rand(1.06..1.15))
          events << [ extra_raise_day, "correction", level, salary, EXTRA_RAISE_NOTES.sample(random: @random), nil ]
        end
      end

      [ to_lines(employee, country, department, events), reviews ]
    end

    # An annual raise line (rarely mistyped with an extra zero and fixed by
    # a correction two days later), with its [variable pay, RSUs], if any.
    # Returns the new salary.
    def add_raise(events, day, level, salary, new_salary, country, last_day, cycle_id, extras)
      new_salary = salary + ROUND_TO[country.code] if new_salary <= salary
      if @random.rand < CORRECTION_CHANCE && day + 2 <= last_day
        events << [ day, "annual_raise", level, new_salary * 10, nil, cycle_id, *extras ]
        events << [ day + 2, "correction", level, new_salary,
                    "Fixes the #{day.strftime('%-d %b %Y')} raise: an extra zero was typed", nil ]
      else
        events << [ day, "annual_raise", level, new_salary, nil, cycle_id, *extras ]
      end
      new_salary
    end

    # The variable pay or RSUs past rounds gave: the country's amount for the
    # top rating (half for the newly joined); nil for nothing.
    def past_amount(amounts, score, share, country_code)
      return nil unless score == VARIABLE_PAY_RATING

      exact(amounts.fetch(country_code) * share)
    end

    def to_lines(employee, country, department, events)
      recorders = events.map { @recorder_ids.sample(random: @recorder_random) }

      events.each_with_index.map do |(added_on, reason, level, salary, note, review_cycle_id, variable_pay_amount, rsu_amount), i|
        {
          employee_id: employee[:id],
          country_id: country.id,
          job_title_id: @job_titles.fetch([ department, level ]).id,
          annual_salary: salary,
          currency: country.currency,
          added_on:,
          recorded_by_id: recorders[i],
          reason:,
          note:,
          review_cycle_id:,
          variable_pay_amount:,
          rsu_amount:,
          # Recorded on the day it applies from, as if HR had kept up.
          created_at: added_on.to_time.change(hour: 10),
          updated_at: added_on.to_time.change(hour: 10)
        }
      end
    end

    def band(country_code, department, level)
      typical = LEVEL_ONE_SALARY.fetch(country_code) * LEVEL_MULTIPLIER.fetch(level) * DEPARTMENT_FACTOR.fetch(department)
      round(typical * @random.rand(0.88..1.12), country_code)
    end

    # Raises, variable pay and RSUs are exact, to 2 decimals: never rounded to
    # a whole unit. Only salaries offered on joining are round numbers.
    def exact(amount) = BigDecimal(amount.to_s).round(2)

    def round(amount, country_code)
      step = ROUND_TO[country_code]
      ((amount / step).round * step).to_i
    end

    def weighted(weights)
      target = @random.rand * weights.values.sum
      weights.each { |key, weight| return key if (target -= weight) <= 0 }
      weights.keys.last
    end

    # Codes start again from ACM-00001 after a full reseed; cycles from 1.
    # On empty tables the next id is 1; after loading, the one after the last.
    RESEEDED = %w[employees salary_histories review_cycles performance_reviews
                  raise_rule_batches raise_rule_lines raise_rules].freeze

    def reset_id_sequences
      RESEEDED.each { |table| ActiveRecord::Base.connection.reset_pk_sequence!(table) }
    end

    # Each raised cycle's rule set, as HR would have applied it a couple of
    # weeks before the cycle ended: the default that gave its raises
    # (PAST_RAISE_PERCENT, plus PROMOTION_EXTRA_PERCENT for 8 and above) and
    # one override per country giving the top rating its PAST_VARIABLE_PAY
    # and PAST_RSU; one rule row per country, department and rating.
    def build_past_rule_sets
      levels = RatingLevel.by_score.to_a
      countries = Country.order(:id).to_a
      tiles = countries.map(&:id).product(Department.order(:id).pluck(:id))
      batches = []
      rule_lines = []
      rules = []
      kept_cycles.select { |c| c[:status] == "raised" }.each do |cycle|
        applied_at = (cycle[:ends_on] - 14).in_time_zone.change(hour: 10)
        batch_id = batches.size + 1
        batches << { id: batch_id, review_cycle_id: cycle[:id], created_by_id: cycle[:created_by_id], created_at: applied_at }
        levels.each.with_index(1) do |level, position|
          line_id = rule_lines.size + 1
          promo = level.promotion_allowed? ? PROMOTION_EXTRA_PERCENT : nil
          percents = { raise_percent: PAST_RAISE_PERCENT.fetch(level.score), promotion_extra_percent: promo }
          rule_lines << { id: line_id, raise_rule_batch_id: batch_id, position:, kind: "default",
                          rating_level_ids: [ level.id ], country_ids: [], department_ids: [], **percents,
                          rsu_amount: nil, variable_pay_amount: nil, created_at: applied_at }
          top = level.score == VARIABLE_PAY_RATING
          tiles.each do |country_id, department_id|
            rules << { review_cycle_id: cycle[:id], country_id:, department_id:, rating_level_id: level.id, **percents,
                       rsu_amount: 0, variable_pay_amount: 0, raise_rule_batch_id: batch_id, raise_rule_line_id: line_id,
                       created_at: applied_at, top: }
          end
        end
        top_id = levels.find { |l| l.score == VARIABLE_PAY_RATING }.id
        countries.each.with_index(levels.size + 1) do |country, position|
          line_id = rule_lines.size + 1
          amount = PAST_VARIABLE_PAY.fetch(country.code)
          rsu = PAST_RSU.fetch(country.code)
          rule_lines << { id: line_id, raise_rule_batch_id: batch_id, position:, kind: "exception",
                          rating_level_ids: [ top_id ], country_ids: [ country.id ], department_ids: [],
                          raise_percent: nil, promotion_extra_percent: nil, rsu_amount: rsu,
                          variable_pay_amount: amount, created_at: applied_at }
          rules.each do |rule|
            next unless rule[:top] && rule[:raise_rule_batch_id] == batch_id && rule[:country_id] == country.id

            rule.merge!(variable_pay_amount: amount, rsu_amount: rsu, raise_rule_line_id: line_id)
          end
        end
      end
      [ batches, rule_lines, rules.each { |rule| rule.delete(:top) } ]
    end
  end
end
