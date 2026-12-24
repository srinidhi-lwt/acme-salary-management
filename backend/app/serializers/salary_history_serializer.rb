# One line of someone's pay history, with its title, department and who
# recorded it. current: whether it is today's salary (the latest line dated
# on or before today), worked out by the caller from the whole history. A
# line dated after today is upcoming. recorded_on: the day HR added it.
class SalaryHistorySerializer
  def initialize(line, current:, today: Date.current)
    @line = line
    @current = current
    @today = today
  end

  def as_json(*)
    {
      id: @line.id,
      added_on: @line.added_on,
      is_current: @current,
      upcoming: @line.added_on > @today,
      recorded_on: @line.created_at.to_date,
      reason: @line.reason,
      note: @line.note,
      annual_salary: SalaryHistory.money(@line.annual_salary),
      currency: @line.currency,
      job_title: @line.job_title.title,
      department: @line.job_title.department.name,
      recorded_by: @line.recorded_by.name,
      # The review cycle whose raise round added this line, e.g. "FY 2025–26".
      review_cycle: @line.review_cycle&.name,
      # One-time cash and the RSU grant's value, in the line's currency; nil
      # when none. Never part of annual_salary.
      variable_pay_amount: SalaryHistory.money(@line.variable_pay_amount),
      rsu_amount: SalaryHistory.money(@line.rsu_amount)
    }
  end
end
