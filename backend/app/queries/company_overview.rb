# The company at a glance: how many active employees there were at the end
# of each of the last 12 months, with who joined and left in between, and
# each country's employees and pay in its own currency. Someone is active up
# to and including their last working day. All worked out in SQL.
class CompanyOverview
  MONTHS = 12

  PAY = "current_salaries.annual_salary".freeze

  def initialize(today: Date.current)
    @today = today
  end

  def as_json(*)
    { months:, countries:, variable_pay_year: }
  end

  # Oldest first, and today last. The first month is what the others are
  # compared with, so it has no joined or left.
  def months
    days = MONTHS.downto(1).map { |ago| today.months_ago(ago).end_of_month } << today
    active = Employee.pick(*days.map { |day| count_if("joined_on <= :day AND (last_working_day IS NULL OR last_working_day >= :day)", day:) })
    joined = Employee.pick(*days.each_cons(2).map { |from, day| count_if("joined_on > :from AND joined_on <= :day", from:, day:) })

    days.each_with_index.map do |day, i|
      next { on: day, active: active[i], joined: nil, left: nil } if i.zero?

      { on: day, active: active[i], joined: joined[i - 1], left: active[i - 1] + joined[i - 1] - active[i] }
    end
  end

  # The countries people work in today, the most employees first.
  def countries
    variable_pay = variable_pay_by_country
    rsus = rsus_by_country
    Employee.active(today).joins(:country, :current_salary).group("countries.id")
            .pluck(*sql("countries.id", "countries.code", "countries.name", "countries.currency", "COUNT(*)", "ROUND(AVG(#{PAY}))", "SUM(#{PAY})"))
            .map do |id, code, name, currency, employees, average, total|
              { code:, name:, currency:, employees:, average: money(average), total: money(total),
                variable_pay: money(variable_pay[id]) || 0, rsus_held: money(rsus[id]) || 0 }
            end.sort_by { |row| [ -row[:employees], row[:name] ] }
  end

  # The year of the latest appraisal raises that have started.
  def variable_pay_year
    @variable_pay_year ||= (ReviewCycle.where(status: "raised", raise_effective_on: ..today).maximum(:raise_effective_on) || today).year
  end

  private

  attr_reader :today

  # All variable pay given that year, also to employees who have left since.
  def variable_pay_by_country
    SalaryHistory.where(added_on: Date.new(variable_pay_year, 1, 1)..[ Date.new(variable_pay_year, 12, 31), today ].min)
                 .group(:country_id).sum(:variable_pay_amount)
  end

  # Everything today's employees have been given so far, by value.
  def rsus_by_country
    SalaryHistory.joins(:employee).merge(Employee.active(today)).where(added_on: ..today)
                 .group("employees.country_id").sum(:rsu_amount)
  end

  def count_if(condition, **days) = Arel.sql("COUNT(*) FILTER (WHERE #{Employee.sanitize_sql([ condition, days ])})")
  def sql(*parts) = parts.map { |part| Arel.sql(part) }
  def money(amount) = SalaryHistory.money(amount)
end
