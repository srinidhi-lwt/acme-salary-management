# Moves each recorded exit from its employee row into exit_events, then
# removes the exit columns from employees. From here on the employee row
# no longer changes when someone leaves.
class MoveExitsToExitEvents < ActiveRecord::Migration[8.1]
  def up
    execute <<~SQL
      INSERT INTO exit_events (employee_id, kind, last_working_day, let_go, note, recorded_by_id, recorded_on, created_at)
      SELECT id, 'recorded', exited_on, 0, exit_note, exit_recorded_by_id, exit_recorded_on, CURRENT_TIMESTAMP
      FROM employees WHERE exited_on IS NOT NULL ORDER BY id
    SQL

    remove_check_constraint :employees, name: "exit_recorded_with_exit_date"
    remove_column :employees, :exit_note
    remove_column :employees, :exit_recorded_on
    remove_reference :employees, :exit_recorded_by, foreign_key: { to_table: :users }
    remove_index :employees, :exited_on
    remove_column :employees, :exited_on
  end

  def down
    add_column :employees, :exited_on, :date
    add_index :employees, :exited_on
    add_reference :employees, :exit_recorded_by, foreign_key: { to_table: :users }
    add_column :employees, :exit_recorded_on, :date
    add_column :employees, :exit_note, :text

    execute <<~SQL
      UPDATE employees SET
        exited_on = (SELECT c.last_working_day FROM current_exits c WHERE c.employee_id = employees.id),
        exit_recorded_by_id = (SELECT c.recorded_by_id FROM current_exits c WHERE c.employee_id = employees.id),
        exit_recorded_on = (SELECT c.recorded_on FROM current_exits c WHERE c.employee_id = employees.id),
        exit_note = (SELECT c.note FROM current_exits c WHERE c.employee_id = employees.id)
    SQL
    add_check_constraint :employees,
                         "(exited_on IS NULL) = (exit_recorded_by_id IS NULL) AND (exited_on IS NULL) = (exit_recorded_on IS NULL)",
                         name: "exit_recorded_with_exit_date"
    # Plain SQL: the ExitEvent model no longer exists.
    execute "DROP TRIGGER exit_events_never_deleted"
    execute "DELETE FROM exit_events"
    execute "CREATE TRIGGER exit_events_never_deleted BEFORE DELETE ON exit_events " \
            "BEGIN SELECT RAISE(ABORT, 'exit events are only ever added: they cannot be deleted'); END"
  end
end
