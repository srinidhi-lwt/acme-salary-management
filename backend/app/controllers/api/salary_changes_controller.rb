module Api
  # POST /api/employees/:employee_id/salary_changes records a pay change:
  # one new salary history line, recorded by the signed-in HR user.
  class SalaryChangesController < ApplicationController
    def create
      employee = Employee.find_by(id: params[:employee_id])
      return render json: { error: "No employee with id #{params[:employee_id]}" }, status: :not_found unless employee

      change = SalaryChange.new(
        employee:, recorded_by: current_user,
        reason: text(:reason),
        added_on: Date.iso8601(text(:added_on).to_s, exception: false),
        annual_salary: Integer(params[:annual_salary].to_s, 10, exception: false),
        job_title: JobTitle.find_by(id: params[:job_title_id].to_s.presence),
        note: text(:note)
      )

      if change.save
        render json: { employee: EmployeeSerializer.new(employee.reload).as_json }, status: :created
      else
        render json: { errors: change.errors.full_messages, field_errors: change.errors.to_hash(true) },
               status: :unprocessable_content
      end
    end
  end
end
