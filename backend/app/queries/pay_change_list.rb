# Every pay change across ACME, newest first: each line after joining, with
# the pay and title before it. Filtered by reason, country, department (of
# the new title) and the day it applies from; 50 a page.
class PayChangeList
  REASONS = (SalaryHistory::REASONS - %w[joining]).freeze
  PER_PAGE = 50

  # The line before each one, found by the (employee_id, added_on) index.
  BEFORE = <<~SQL.squish.freeze
    INNER JOIN LATERAL (
      SELECT p.annual_salary, p.job_title_id FROM salary_histories p
      WHERE p.employee_id = salary_histories.employee_id
        AND (p.added_on, p.id) < (salary_histories.added_on, salary_histories.id)
      ORDER BY p.added_on DESC, p.id DESC LIMIT 1
    ) before ON TRUE
  SQL

  def initialize(params, today: Date.current)
    @params = params
    @today = today
  end

  def as_json(*)
    { changes: rows(filtered.limit(PER_PAGE).offset((page - 1) * PER_PAGE)),
      meta: { total: filtered.count, page:, per_page: PER_PAGE } }
  end

  # Everything the filters find, a batch at a time, for the download.
  def each_row(&)
    filtered.pluck(:id).each_slice(1_000) { |ids| rows(filtered.where(id: ids)).each(&) }
  end

  private

  attr_reader :params, :today

  def filtered
    scope = SalaryHistory.where(reason: reasons).order(added_on: :desc, id: :desc)
    scope = scope.where(country_id: Country.where(code: list(:country)).select(:id)) if list(:country).any?
    scope = scope.where(job_title_id: JobTitle.where(department_id: list(:department)).select(:id)) if list(:department).any?
    scope = scope.where(added_on: since..) if since
    scope
  end

  def rows(scope)
    lines = scope.joins(BEFORE).select("salary_histories.*", "before.annual_salary AS pay_before", "before.job_title_id AS title_before_id")
                 .includes(:employee, :country, :recorded_by, :review_cycle, job_title: :department).to_a
    titles = JobTitle.where(id: lines.map { |l| l["title_before_id"] }.uniq).pluck(:id, :title).to_h
    lines.map { |line| row(line, titles) }
  end

  def row(line, titles)
    before = line["pay_before"]
    {
      id: line.id, employee_id: line.employee_id, code: line.employee.code, full_name: line.employee.full_name,
      country: line.country.name, department: line.job_title.department.name,
      reason: line.reason, added_on: line.added_on, upcoming: line.added_on > today,
      job_title: line.job_title.title, title_before: titles.fetch(line["title_before_id"]), currency: line.currency,
      salary_before: SalaryHistory.money(before), salary_after: SalaryHistory.money(line.annual_salary),
      percent: ((line.annual_salary / before - 1) * 100).round(1).to_f,
      review_cycle: line.review_cycle&.name, recorded_by: line.recorded_by.name, note: line.note
    }
  end

  def reasons = (list(:reason) & REASONS).presence || REASONS

  def since
    Date.iso8601(params[:since].to_s) if params[:since].is_a?(String)
  rescue Date::Error
    nil
  end

  def page = (Integer(params[:page].to_s, 10, exception: false) || 1).clamp(1, EmployeeSearch::MAX_PAGE)

  # Accepts "IN,US"; anything that isn't plain text is ignored.
  def list(key) = params[key].is_a?(String) ? params[key].split(",").map(&:strip).reject(&:empty?) : []
end
