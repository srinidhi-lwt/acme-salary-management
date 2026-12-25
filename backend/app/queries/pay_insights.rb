# How one country pays its people today, in its own currency: the total,
# middle (median), average, lowest and highest yearly pay; the same by job
# title; total and middle by team; middle pay by years at ACME; and how the
# yearly total has grown. Everyone still working there counts, contractors
# and people on notice included. All worked out in SQL.
class PayInsights
  # Completed years at ACME: [name, from, below].
  YEARS = [ [ "Under 1", 0, 1 ], [ "1 to 3", 1, 3 ], [ "3 to 5", 3, 5 ], [ "5 to 10", 5, 10 ], [ "10 or more", 10, nil ] ].freeze
  GROWTH_YEARS = 5

  PAY = "current_salaries.annual_salary".freeze
  MEDIAN = "ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY #{PAY})::numeric)".freeze

  def initialize(country, today: Date.current)
    @country = country
    @today = today
  end

  def as_json(*)
    {
      country: { code: country.code, name: country.name, currency: country.currency },
      totals:, by_job:, by_department:, by_years:, growth:
    }
  end

  def totals
    people_count, total, median, average, lowest, highest =
      people.pick(*sql("COUNT(*)", "SUM(#{PAY})", MEDIAN, "ROUND(AVG(#{PAY}))", "MIN(#{PAY})", "MAX(#{PAY})"))
    { people: people_count, total: money(total), median: money(median), average: money(average),
      lowest: money(lowest), highest: money(highest) }
  end

  # In promotion order within each department, most junior first.
  def by_job
    people.group("departments.id", "departments.name", "job_titles.id", "job_titles.title", "job_titles.level")
          .order("departments.name", "job_titles.level")
          .pluck(*sql("departments.id", "job_titles.id", "job_titles.title", "COUNT(*)", MEDIAN, "ROUND(AVG(#{PAY}))",
                      "MIN(#{PAY})", "MAX(#{PAY})"))
          .map do |department_id, id, title, count, median, average, lowest, highest|
            { department_id:, id:, title:, people: count, median: money(median), average: money(average),
              lowest: money(lowest), highest: money(highest) }
          end
  end

  # Where the money goes: the most first.
  def by_department
    people.group("departments.id", "departments.name")
          .pluck(*sql("departments.id", "departments.name", "COUNT(*)", "SUM(#{PAY})", MEDIAN))
          .map { |id, name, count, total, median| { id:, name:, people: count, total: money(total), median: money(median) } }
          .sort_by { |row| [ -row[:total], row[:name] ] }
  end

  def by_years
    found = people.group("years").pluck(*sql("#{years_case} AS years", "COUNT(*)", MEDIAN)).to_h { |years, *rest| [ years, rest ] }
    YEARS.map do |name, *|
      count, median = found[name]
      { years: name, people: count || 0, median: money(median) }
    end
  end

  # The yearly total on this day in each of the last years, oldest first,
  # from the pay each person had that day.
  def growth
    GROWTH_YEARS.downto(0).map { |ago| on(today.years_ago(ago)) }
  end

  private

  attr_reader :country, :today

  def people
    Employee.active(today).where(country_id: country.id).joins(current_salary: { job_title: :department })
  end

  def on(day)
    count, total = SalaryHistory
      .from(SalaryHistory.joins(:employee).merge(Employee.active(day))
                         .where(employees: { country_id: country.id }, added_on: ..day)
                         .select("DISTINCT ON (salary_histories.employee_id) salary_histories.annual_salary")
                         .order("salary_histories.employee_id", "salary_histories.added_on DESC", "salary_histories.id DESC"), :paid)
      .pick(*sql("COUNT(*)", "SUM(paid.annual_salary)"))
    { on: day, people: count, total: money(total) || 0 }
  end

  def years_case
    whens = YEARS.reverse.map { |name, from, _| "WHEN employees.joined_on <= '#{today.years_ago(from).iso8601}' THEN '#{name}'" }
    "CASE #{whens.join(' ')} ELSE '#{YEARS.first.first}' END"
  end

  def sql(*parts) = parts.map { |part| Arel.sql(part) }
  def money(amount) = SalaryHistory.money(amount)
end
