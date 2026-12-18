# One line of someone's pay history, with its title and department named.
class SalaryHistorySerializer
  def initialize(line)
    @line = line
  end

  def as_json(*)
    {
      id: @line.id,
      added_on: @line.added_on,
      edited_on: @line.edited_on,
      is_current: @line.is_current,
      reason: @line.reason,
      note: @line.note,
      annual_salary: @line.annual_salary,
      currency: @line.currency,
      job_title: @line.job_title.title,
      department: @line.job_title.department.name
    }
  end
end
