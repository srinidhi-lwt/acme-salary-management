module Api
  class EmployeesController < ApplicationController
    DEFAULT_PER_PAGE = 25
    MAX_PER_PAGE = 100

    def index
      scope = Employee.includes(:country, current_salary: { job_title: :department }).order(:id)
      total = scope.count
      employees = scope.limit(per_page).offset((page - 1) * per_page)

      render json: {
        employees: employees.map { |employee| EmployeeSerializer.new(employee).as_json },
        meta: { total:, page:, per_page: }
      }
    end

    private

    def page = [ params.fetch(:page, 1).to_i, 1 ].max
    def per_page = params.fetch(:per_page, DEFAULT_PER_PAGE).to_i.clamp(1, MAX_PER_PAGE)
  end
end
