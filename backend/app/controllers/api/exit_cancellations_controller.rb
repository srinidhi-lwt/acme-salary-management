module Api
  # POST /api/employees/:employee_id/exit/cancellation cancels someone's
  # current exit while they are on notice, by adding a "cancelled" event.
  class ExitCancellationsController < ApplicationController
    def create
      employee = Employee.find_by(id: params[:employee_id])
      return render json: { error: "No employee with id #{params[:employee_id]}" }, status: :not_found unless employee

      cancellation = ExitCancellation.new(employee:, recorded_by: current_user, note: text(:note))

      if cancellation.save
        render json: { employee: EmployeeSerializer.new(employee).as_json }, status: :created
      else
        render json: { errors: cancellation.errors.full_messages }, status: :unprocessable_content
      end
    end
  end
end
