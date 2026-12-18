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

      history = employee.salary_histories.chronological.includes(:recorded_by, :edited_by, job_title: :department)

      render json: {
        employee: EmployeeSerializer.new(employee).as_json,
        exit: exit_details(employee),
        salary_history: history.map { |line| SalaryHistorySerializer.new(line).as_json }
      }
    end

    private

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
