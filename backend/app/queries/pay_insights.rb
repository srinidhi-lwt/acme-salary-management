# How one country pays its employees today, in its own currency: by job
# title, by department and by years at ACME. Everyone still working there
# counts, contractors and those on notice included. All worked out in SQL.
class PayInsights
  # Completed years at ACME: [name, from].
  YEARS = [ [ "Under 1", 0 ], [ "1 to 3", 1 ], [ "3 to 5", 3 ], [ "5 to 10", 5 ], [ "10 or more", 10 ] ].freeze

  PAY = "current_salaries.annual_salary".freeze
  AVERAGE = "ROUND(AVG(#{PAY}))".freeze

  def initialize(country, today: Date.current)
    @country = country
    @today = today
  end

  def as_json(*)
    { country: { code: country.code, name: country.name, currency: country.currency }, totals:, by_job:, by_department:, by_years: }
  end

  def totals
    count, lowest, highest = employees.pick(*sql("COUNT(*)", "MIN(#{PAY})", "MAX(#{PAY})"))
    { employees: count, lowest: money(lowest), highest: money(highest) }
  end

  # In promotion order within each department, most junior first.
  def by_job
    employees.group("departments.id", "departments.name", "job_titles.id", "job_titles.title", "job_titles.level")
             .order("departments.name", "job_titles.level")
             .pluck(*sql("departments.id", "job_titles.id", "job_titles.title", "COUNT(*)", AVERAGE, "MIN(#{PAY})", "MAX(#{PAY})"))
             .map do |department_id, id, title, count, average, lowest, highest|
               { department_id:, id:, title:, employees: count, average: money(average), lowest: money(lowest), highest: money(highest) }
             end
  end

  # The department that costs the most first.
  def by_department
    employees.group("departments.id", "departments.name")
             .pluck(*sql("departments.id", "departments.name", "COUNT(*)", AVERAGE, "SUM(#{PAY})"))
             .map { |id, name, count, average, total| { id:, name:, employees: count, average: money(average), total: money(total) } }
             .sort_by { |row| [ -row[:total], row[:name] ] }
  end

  def by_years
    found = employees.group("years").pluck(*sql("#{years_case} AS years", "COUNT(*)", AVERAGE)).to_h { |years, *rest| [ years, rest ] }
    YEARS.map do |name, _|
      count, average = found[name]
      { years: name, employees: count || 0, average: money(average) }
    end
  end

  private

  attr_reader :country, :today

  def employees
    Employee.active(today).where(country_id: country.id).joins(current_salary: { job_title: :department })
  end

  def years_case
    whens = YEARS.reverse.map { |name, from| "WHEN employees.joined_on <= '#{today.years_ago(from).iso8601}' THEN '#{name}'" }
    "CASE #{whens.join(' ')} ELSE '#{YEARS.first.first}' END"
  end

  def sql(*parts) = parts.map { |part| Arel.sql(part) }
  def money(amount) = SalaryHistory.money(amount)
end
