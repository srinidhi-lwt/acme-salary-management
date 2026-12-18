module Api
  # POST /api/employees/:employee_id/exit records that someone is leaving.
  class ExitsController < ApplicationController
    def create
      employee = Employee.find_by(id: params[:employee_id])
      return render json: { error: "No employee with id #{params[:employee_id]}" }, status: :not_found unless employee

      record = ExitRecord.new(
        employee:, recorded_by: current_user,
        last_working_day: text(:last_working_day),
        immediate: params[:immediate].in?([ true, "true" ]),
        note: text(:note)
      )

      if record.save
        render json: { employee: EmployeeSerializer.new(employee).as_json }, status: :created
      else
        render json: { errors: record.errors.full_messages }, status: :unprocessable_content
      end
    end

    private

    # Only plain values: anything else (an array, a hash) is treated as missing.
    def text(key) = params[key].is_a?(String) ? params[key] : nil
  end
end
