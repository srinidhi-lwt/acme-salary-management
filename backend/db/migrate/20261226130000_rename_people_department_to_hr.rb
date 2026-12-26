# "People" next to a count of employees was confusing. Its jobs were already
# HR Associate, HR Manager and HR Head.
class RenamePeopleDepartmentToHr < ActiveRecord::Migration[8.1]
  def up = execute("UPDATE departments SET name = 'HR' WHERE name = 'People'")
  def down = execute("UPDATE departments SET name = 'People' WHERE name = 'HR'")
end
