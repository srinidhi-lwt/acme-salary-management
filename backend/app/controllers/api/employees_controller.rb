module Api
  class EmployeesController < ApplicationController
    def index
      result = EmployeeSearch.new(params).call

      render json: {
        employees: result.employees.map { |employee| EmployeeSerializer.new(employee).as_json },
        meta: { total: result.total, page: result.page, per_page: result.per_page }
      }
    end

    # One person with their whole pay history, oldest first, as recorded.
    def show
      employee = Employee.includes(:country, current_exit: :recorded_by, current_salary: { job_title: :department }).find_by(id: params[:id])
      return render json: { error: "No employee with id #{params[:id]}" }, status: :not_found unless employee

      history = employee.salary_histories.chronological.includes(:recorded_by, job_title: :department).to_a
      today = Date.current
      current_line = history.reverse.find { |line| line.added_on <= today }

      render json: {
        employee: EmployeeSerializer.new(employee).as_json,
        exit: exit_details(employee),
        exit_history: employee.exit_events.includes(:recorded_by).map { |event| exit_event_details(event) },
        salary_history: history.map { |line| SalaryHistorySerializer.new(line, current: line.equal?(current_line), today:).as_json },
        pay_change: pay_change_options(employee)
      }
    end

    # PATCH /api/employees/:id changes the full name and email; nothing else
    # is read. Problems come back by field (field_errors) to show under each.
    def update
      employee = Employee.find_by(id: params[:id])
      return render json: { error: "No employee with id #{params[:id]}" }, status: :not_found unless employee

      edit = EmployeeDetailsEdit.new(employee:, full_name: text(:full_name), email: text(:email))
      if edit.save
        render json: { employee: EmployeeSerializer.new(employee).as_json }
      else
        render json: { errors: edit.errors.full_messages, field_errors: edit.errors.to_hash(true) },
               status: :unprocessable_content
      end
    end

    private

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
        base: { annual_salary: current.annual_salary, added_on: current.added_on, job_title: current.job_title.title,
                upcoming: current.added_on > Date.current },
        current_job_title_id: current.job_title_id,
        promotion_titles: titles.select { |t| t.senior_to?(current.job_title) }.map { |t| { id: t.id, title: t.title } },
        correction_titles: titles.map { |t| { id: t.id, title: t.title } }
      }
    end

    # Every exit recorded or cancelled, oldest first, exactly as added.
    def exit_event_details(event)
      {
        id: event.id,
        kind: event.kind,
        last_working_day: event.last_working_day,
        let_go: event.let_go,
        cancels_id: event.cancels_id,
        note: event.note,
        recorded_by: event.recorded_by.name,
        recorded_on: event.recorded_on
      }
    end

    def exit_details(employee)
      exit = employee.current_exit or return

      {
        last_working_day: exit.last_working_day,
        let_go: exit.let_go,
        recorded_by: exit.recorded_by.name,
        recorded_on: exit.recorded_on,
        note: exit.note
      }
    end
  end
end
