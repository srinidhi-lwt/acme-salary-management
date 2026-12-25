# Finds employees for the directory: one search box plus filters, sorted
# and paged on the server so it stays fast at 10,000 people.
#
# Department, job title and salary come from each person's latest salary
# history line (the current_salaries view).
class EmployeeSearch
  # on_notice: still active, with an exit recorded and the last day ahead.
  STATUSES = %w[active on_notice left all].freeze
  TENURE_YEARS = { "1" => 1, "3" => 3, "5" => 5, "6" => 6, "10" => 10 }.freeze
  SORTS = %w[name joined salary].freeze
  DEFAULT_PER_PAGE = 50
  MAX_PER_PAGE = 100
  # Far past the last page, and still a number the database can skip to.
  MAX_PAGE = 100_000

  Result = Data.define(:employees, :total, :page, :per_page)

  def initialize(params, today: Date.current)
    @params = params
    @today = today
  end

  def call
    scope = filtered
    total = scope.count
    employees = sorted(scope)
                .includes(:country, :upcoming_salary, current_salary: { job_title: :department })
                .limit(per_page).offset((page - 1) * per_page)

    Result.new(employees:, total:, page:, per_page:)
  end

  # Everyone the filters find, in the same order, for the download.
  def everyone = sorted(filtered).includes(:country, current_salary: { job_title: :department })

  # Figures for the people the filters find (paging and sort aside): how
  # many, on notice, full-time and contractors, joined and left in the
  # last 12 months, pay by country (each in its own currency) and people
  # by department. "Left" ignores the status filter, which would hide them.
  def stats
    scope = filtered
    year_ago = today - 1.year
    {
      people: scope.count,
      on_notice: scope.merge(Employee.on_notice(today)).count,
      by_employment_type: scope.group(:employment_type).count,
      joined_last_year: scope.where(joined_on: year_ago..today).count,
      left_last_year: filtered(with_status: false).where(last_working_day: year_ago...today).count,
      by_country: scope.joins(:country).group("countries.code", "countries.name", "countries.currency")
                       .pluck(Arel.sql("countries.code, countries.name, countries.currency, COUNT(*), " \
                                       "ROUND(AVG(current_salaries.annual_salary)), " \
                                       "ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY current_salaries.annual_salary)::numeric), " \
                                       "SUM(current_salaries.annual_salary), MIN(current_salaries.annual_salary), " \
                                       "MAX(current_salaries.annual_salary)"))
                       .map do |code, name, currency, people, average, median, total, lowest, highest|
                         { code:, name:, currency:, people:, average_salary: average.to_i, median_salary: median.to_i,
                           total_salary: SalaryHistory.money(total), lowest_salary: SalaryHistory.money(lowest),
                           highest_salary: SalaryHistory.money(highest) }
                       end.sort_by { |row| -row[:people] },
      by_department: scope.joins("INNER JOIN departments ON departments.id = job_titles.department_id")
                          .group("departments.id", "departments.name").count
                          .map { |(id, name), people| { id:, name:, people: } }.sort_by { |row| -row[:people] }
    }
  end

  private

  attr_reader :params, :today

  def filtered(with_status: true)
    scope = Employee.joins(current_salary: :job_title)
    scope = by_status(scope) if with_status
    scope = scope.where(country_id: Country.where(code: list(:country)).select(:id)) if list(:country).any?
    scope = scope.where(job_titles: { department_id: list(:department) }) if list(:department).any?
    scope = scope.where(current_salaries: { job_title_id: list(:job_title) }) if list(:job_title).any?
    scope = scope.where(employment_type: params[:employment_type]) if Employee::EMPLOYMENT_TYPES.include?(params[:employment_type])
    scope = by_tenure(scope)
    by_search(scope)
  end

  def by_status(scope)
    case status
    when "active" then scope.merge(Employee.active(today))
    when "on_notice" then scope.merge(Employee.on_notice(today))
    when "left" then scope.merge(Employee.exited(today))
    else scope
    end
  end

  # Years at ACME are counted to today, or to the last working day once it
  # has passed.
  def by_tenure(scope)
    tenure = text(:tenure)

    if tenure == "under_1"
      scope.where("employees.joined_on > #{years_before_end(1)}")
    elsif (years = TENURE_YEARS[tenure])
      scope.where("employees.joined_on <= #{years_before_end(years)}")
    else
      scope
    end
  end

  def years_before_end(years)
    today_sql = "CAST(#{Employee.connection.quote(today.iso8601)} AS date)"
    "CAST(LEAST(COALESCE(employees.last_working_day, #{today_sql}), #{today_sql}) - INTERVAL '#{Integer(years)} years' AS date)"
  end

  # Digits or an ACM- code find that one person; anything else matches
  # any part of the name or email, ignoring capitals.
  def by_search(scope)
    query = text(:q).strip
    return scope if query.empty?

    id = query.match?(/\A\d+\z/) ? query.to_i : Employee.id_from_code(query)
    return scope.where(id:) if id

    pattern = "%#{Employee.sanitize_sql_like(query.downcase)}%"
    scope.where("LOWER(employees.full_name) LIKE :p OR employees.email LIKE :p", p: pattern)
  end

  def sorted(scope)
    direction = params[:dir] == "desc" ? :desc : :asc

    case sort
    when "joined" then scope.order(joined_on: direction, id: direction)
    when "salary" then scope.order(CurrentSalary.arel_table[:annual_salary].public_send(direction), id: direction)
    else scope.order(full_name: direction, id: direction)
    end
  end

  def status = STATUSES.include?(params[:status]) ? params[:status] : "active"

  # Salaries in different currencies can't be ranked together, so salary
  # sorting only applies when exactly one country is chosen.
  def sort
    requested = SORTS.include?(params[:sort]) ? params[:sort] : "name"
    requested == "salary" && list(:country).size != 1 ? "name" : requested
  end

  # Accepts "IN,US" or repeated values (country[]=IN&country[]=US);
  # anything else, such as a nested hash, is ignored.
  def list(key)
    value = params[key]
    values = value.is_a?(Array) ? value : [ value ]
    values.grep(String).flat_map { |v| v.split(",") }.map(&:strip).reject(&:empty?)
  end

  # Values that arrive in the wrong shape, such as page[]=2, fall back
  # to the defaults instead of failing.
  def text(key) = params[key].is_a?(String) ? params[key] : ""
  def number(key, default) = Integer(text(key), 10, exception: false) || default

  def page = number(:page, 1).clamp(1, MAX_PAGE)
  def per_page = number(:per_page, DEFAULT_PER_PAGE).clamp(1, MAX_PER_PAGE)
end
