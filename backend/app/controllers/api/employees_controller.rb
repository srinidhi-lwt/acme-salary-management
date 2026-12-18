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

      render json: {
        employee: EmployeeSerializer.new(employee).as_json,
        exit: exit_details(employee),
        exit_history: employee.exit_events.includes(:recorded_by).map { |event| exit_event_details(event) },
        salary_history: history.map { |line| SalaryHistorySerializer.new(line, current: line.equal?(history.last)).as_json }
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
