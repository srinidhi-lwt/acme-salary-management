module Api
  class EmployeesController < ApplicationController
    def index
      result = EmployeeSearch.new(params).call

      render json: {
        employees: result.employees.map { |employee| EmployeeSerializer.new(employee).as_json },
        meta: { total: result.total, page: result.page, per_page: result.per_page }
      }
    end
  end
end
