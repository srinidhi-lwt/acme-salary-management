# A pay change can now be recorded ahead of its month. Today's salary is the
# latest line dated on or before today; a later line is upcoming until its
# date comes, when it becomes today's salary by itself: nothing is updated.
#
# date('now') is the database's UTC date, the same as the app's Date.current.
class CurrentSalaryCountsOnlyLinesUpToToday < ActiveRecord::Migration[8.1]
  def up
    execute "DROP VIEW current_salaries"
    execute <<~SQL
      CREATE VIEW current_salaries AS
      SELECT s.* FROM salary_histories s
      WHERE s.added_on <= date('now')
        AND NOT EXISTS (
          SELECT 1 FROM salary_histories later
          WHERE later.employee_id = s.employee_id AND later.added_on <= date('now') AND later.id > s.id
        )
    SQL
  end

  def down
    execute "DROP VIEW current_salaries"
    execute <<~SQL
      CREATE VIEW current_salaries AS
      SELECT s.* FROM salary_histories s
      WHERE NOT EXISTS (SELECT 1 FROM salary_histories later WHERE later.employee_id = s.employee_id AND later.id > s.id)
    SQL
  end
end
