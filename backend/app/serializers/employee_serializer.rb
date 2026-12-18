class EmployeeSerializer
  def initialize(employee)
    @employee = employee
  end

  def as_json(*)
    {
      id: @employee.id,
      code: @employee.code,
      full_name: @employee.full_name,
      email: @employee.email,
      department: @employee.department,
      job_title: @employee.job_title,
      country_code: @employee.country_code,
      country_name: @employee.country&.name,
      currency: @employee.currency,
      employment_type: @employee.employment_type,
      joined_on: @employee.joined_on,
      exited_on: @employee.exited_on,
      status: @employee.exited? ? "exited" : "active"
    }
  end
end
