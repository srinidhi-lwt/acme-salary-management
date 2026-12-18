# Read-only: each person's latest salary history line, from the
# current_salaries database view. It is their pay and job title today.
# The latest line is the last one saved: the database refuses a line dated
# before someone's latest one.
class CurrentSalary < ApplicationRecord
  belongs_to :employee
  belongs_to :country
  belongs_to :job_title
  belongs_to :recorded_by, class_name: "User"

  def readonly? = true
end
