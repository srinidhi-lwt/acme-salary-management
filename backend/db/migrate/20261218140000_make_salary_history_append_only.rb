# Makes salary history only ever added to: a pay change adds a line and no
# earlier line is touched. What was written onto the older line is now
# worked out instead:
#   - today's salary is each person's latest line (the current_salaries
#     view), not a line flagged is_current;
#   - "replaced on / by" are the next line's date and who recorded it, not
#     edited_on and edited_by.
# The database refuses a line dated before the person's latest one, so the
# latest line is always the last one saved, and refuses any change or
# deletion (AppendOnly).
class MakeSalaryHistoryAppendOnly < ActiveRecord::Migration[8.1]
  LATER_LINE = "SELECT 1 FROM salary_histories later " \
               "WHERE later.employee_id = s.employee_id AND later.id > s.id"

  CURRENT_SALARIES = <<~SQL.squish
    CREATE VIEW current_salaries AS
    SELECT s.* FROM salary_histories s WHERE NOT EXISTS (#{LATER_LINE})
  SQL

  NO_BACK_DATING = <<~SQL.squish
    CREATE TRIGGER salary_histories_no_back_dating BEFORE INSERT ON salary_histories
    WHEN EXISTS (SELECT 1 FROM salary_histories s WHERE s.employee_id = NEW.employee_id AND s.added_on > NEW.added_on)
    BEGIN SELECT RAISE(ABORT, 'a salary line can''t be dated before the person''s latest line'); END
  SQL

  def up
    check_the_latest_line_is_the_last_saved

    remove_check_constraint :salary_histories, name: "edited_on_matches_is_current"
    remove_check_constraint :salary_histories, name: "edited_by_matches_edited_on"
    remove_index :salary_histories, name: "index_salary_histories_one_current_per_employee"
    remove_index :salary_histories, name: "index_salary_histories_current_for_insights"
    remove_reference :salary_histories, :edited_by, foreign_key: { to_table: :users }, index: true
    remove_column :salary_histories, :edited_on, :date
    remove_column :salary_histories, :is_current, :boolean, default: false, null: false

    # Finds whether someone has a later line in one step (employee, then id).
    add_index :salary_histories, :employee_id, name: "index_salary_histories_latest_line"
    execute CURRENT_SALARIES
    execute NO_BACK_DATING
    SalaryHistory.guard_sql.each { |sql| execute sql }
  end

  def down
    SalaryHistory.guard_triggers.each { |name| execute "DROP TRIGGER #{name}" }
    execute "DROP TRIGGER salary_histories_no_back_dating"
    execute "DROP VIEW current_salaries"
    remove_index :salary_histories, name: "index_salary_histories_latest_line"

    add_column :salary_histories, :is_current, :boolean, default: false, null: false
    add_column :salary_histories, :edited_on, :date
    add_reference :salary_histories, :edited_by, foreign_key: { to_table: :users }

    next_line = "FROM salary_histories later WHERE later.employee_id = salary_histories.employee_id " \
                "AND later.id > salary_histories.id ORDER BY later.id LIMIT 1"
    execute <<~SQL.squish
      UPDATE salary_histories SET
        is_current = NOT EXISTS (SELECT 1 #{next_line}),
        edited_on = (SELECT later.added_on #{next_line}),
        edited_by_id = (SELECT later.recorded_by_id #{next_line})
    SQL

    add_index :salary_histories, :employee_id, unique: true, where: "is_current",
                                               name: "index_salary_histories_one_current_per_employee"
    add_index :salary_histories, %i[country_id job_title_id annual_salary], where: "is_current",
                                                                            name: "index_salary_histories_current_for_insights"
    add_check_constraint :salary_histories, "(is_current AND edited_on IS NULL) OR (NOT is_current AND edited_on IS NOT NULL)",
                         name: "edited_on_matches_is_current"
    add_check_constraint :salary_histories, "(edited_on IS NULL) = (edited_by_id IS NULL)", name: "edited_by_matches_edited_on"
  end

  private

  # The latest line must already be the last one saved, and the one marked
  # current, for everyone; otherwise stop and change nothing.
  def check_the_latest_line_is_the_last_saved
    mismatches = select_value(<<~SQL.squish).to_i
      SELECT COUNT(*) FROM salary_histories s
      WHERE s.is_current <> (NOT EXISTS (#{LATER_LINE}))
         OR EXISTS (#{LATER_LINE} AND later.added_on < s.added_on)
    SQL
    raise "#{mismatches} salary lines are out of order: fix them before making salary history append-only" if mismatches.positive?
  end
end
