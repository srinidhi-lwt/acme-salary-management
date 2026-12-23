class EmployeeSerializer
  def initialize(employee)
    @employee = employee
  end

  def as_json(*)
    current = @employee.current_salary
    upcoming = @employee.upcoming_salary

    {
      id: @employee.id,
      code: @employee.code,
      full_name: @employee.full_name,
      email: @employee.email,
      country_code: @employee.country.code,
      country_name: @employee.country.name,
      employment_type: @employee.employment_type,
      joined_on: @employee.joined_on,
      exited_on: @employee.exited_on,
      status: @employee.status,
      job_title: current&.job_title&.title,
      department: current&.job_title&.department&.name,
      annual_salary: SalaryHistory.money(current&.annual_salary),
      currency: current&.currency,
      # Pay recorded ahead of its date, shown under today's pay.
      upcoming_salary: upcoming && { annual_salary: SalaryHistory.money(upcoming.annual_salary), added_on: upcoming.added_on, reason: upcoming.reason }
    }
  end
end
