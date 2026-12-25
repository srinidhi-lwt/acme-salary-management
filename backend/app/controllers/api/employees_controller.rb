module Api
  class EmployeesController < ApplicationController
    def index
      result = EmployeeSearch.new(params).call

      render json: {
        employees: result.employees.map { |employee| EmployeeSerializer.new(employee).as_json },
        meta: { total: result.total, page: result.page, per_page: result.per_page }
      }
    end

    # GET /api/employees/stats: figures for everyone the same filters find.
    def stats
      render json: EmployeeSearch.new(params).stats
    end

    EXPORT_HEADINGS = [ "Code", "Name", "Email", "Status", "Country", "Department", "Job title", "Employment type", "Joined",
                        "Last working day", "Currency", "Yearly salary" ].freeze
    STATUS_TEXT = { "active" => "Active", "on_notice" => "On notice", "exited" => "Left" }.freeze

    # GET /api/employees/export: everyone the same filters find, for Excel.
    def export
      rows = EmployeeSearch.new(params).everyone.map do |e|
        [ e.code, e.full_name, e.email, STATUS_TEXT.fetch(e.status), e.country.name, e.department.name, e.job_title.title,
          e.employment_type == "contractor" ? "Contractor" : "Full-time", e.joined_on, e.exited_on, e.current_salary.currency,
          e.current_salary.annual_salary ]
      end
      send_spreadsheet("people-and-salaries", EXPORT_HEADINGS, rows)
    end

    # One person with their whole pay history, oldest first, as recorded.
    def show
      employee = Employee.includes(:country, current_salary: { job_title: :department }).find_by(id: params[:id])
      return render json: { error: "No employee with id #{params[:id]}" }, status: :not_found unless employee

      history = employee.salary_histories.chronological.includes(:recorded_by, :review_cycle, job_title: :department).to_a
      today = Date.current
      current_line = history.reverse.find { |line| line.added_on <= today }

      render json: {
        employee: EmployeeSerializer.new(employee).as_json,
        salary_history: history.map { |line| SalaryHistorySerializer.new(line, current: line.equal?(current_line), today:).as_json },
        pay_change: pay_change_options(employee),
        performance_reviews: performance_reviews(employee)
      }
    end

    private

    # The person's rating in each review cycle, newest first, as sent by
    # Performance management.
    def performance_reviews(employee)
      employee.performance_reviews.joins(:review_cycle).includes(:review_cycle, :rating_level)
              .order("review_cycles.starts_on DESC").map do |review|
        {
          review_cycle: review.review_cycle.name,
          score: review.rating_level.score,
          out_of: review.rating_level.out_of,
          label: review.rating_level.label,
          promoted: review.promoted,
          rated_on: review.rated_on
        }
      end
    end

    # What the Record pay change form can offer this person. A change follows
    # the latest line (base), which may be upcoming. Once an exit is recorded,
    # or while a change is upcoming, only a correction.
    def pay_change_options(employee)
      current = SalaryChange.latest_line(employee) or return nil
      titles = JobTitle.where(department_id: current.job_title.department_id).order(:level)

      {
        reasons: SalaryChange.reasons_for(employee),
        months: SalaryChange.months_for(employee),
        max_change_percent: SalaryChange::MAX_CHANGE_PERCENT,
        # The most a raise can be from each month, after recent raises.
        highest_by_month: SalaryChange.highest_by_month(employee),
        base: { annual_salary: SalaryHistory.money(current.annual_salary), added_on: current.added_on, job_title: current.job_title.title,
                upcoming: current.added_on > Date.current },
        current_job_title_id: current.job_title_id,
        promotion_titles: titles.select { |t| t.senior_to?(current.job_title) }.map { |t| { id: t.id, title: t.title } },
        correction_titles: titles.map { |t| { id: t.id, title: t.title } }
      }
    end
  end
end
