# One line of someone's pay history, with its title, department and who
# recorded it. current: whether it is the person's latest line, worked out
# by the caller from the whole history.
class SalaryHistorySerializer
  def initialize(line, current:)
    @line = line
    @current = current
  end

  def as_json(*)
    {
      id: @line.id,
      added_on: @line.added_on,
      is_current: @current,
      reason: @line.reason,
      note: @line.note,
      annual_salary: @line.annual_salary,
      currency: @line.currency,
      job_title: @line.job_title.title,
      department: @line.job_title.department.name,
      recorded_by: @line.recorded_by.name
    }
  end
end
