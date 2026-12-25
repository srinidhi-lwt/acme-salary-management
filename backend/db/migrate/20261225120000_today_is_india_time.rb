# "Today" is India's date (IST, UTC+5:30, no daylight saving), the same as
# the app's Date.current (config.time_zone): a pay line dated 1 Apr becomes
# today's salary at midnight IST, not at 05:30 IST.
class TodayIsIndiaTime < ActiveRecord::Migration[8.1]
  def up = current_salaries_on("date('now', '+330 minutes')")
  def down = current_salaries_on("date('now')")

  private

  def current_salaries_on(today)
    execute "DROP VIEW current_salaries"
    execute <<~SQL
      CREATE VIEW current_salaries AS
      SELECT s.* FROM salary_histories s
      WHERE s.added_on <= #{today}
        AND NOT EXISTS (
          SELECT 1 FROM salary_histories later
          WHERE later.employee_id = s.employee_id AND later.added_on <= #{today} AND later.id > s.id
        )
    SQL
  end
end
