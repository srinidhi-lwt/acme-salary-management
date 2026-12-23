# Exits now come from ACME's Joining and Leaving system: this app only
# reads each person's last working day (empty while they stay) and never
# records or cancels an exit. Each person's current exit date moves onto
# their employee row; the exit events and their cancellations go.
class ReadLastWorkingDayFromEmployees < ActiveRecord::Migration[8.1]
  def up
    add_column :employees, :last_working_day, :date
    add_index :employees, :last_working_day
    execute <<~SQL
      UPDATE employees SET last_working_day =
        (SELECT c.last_working_day FROM current_exits c WHERE c.employee_id = employees.id)
    SQL

    execute "DROP VIEW current_exits"
    drop_table :exit_events # its triggers go with it
  end

  # Puts back one recorded exit per person who has a last working day,
  # recorded by the first user on that day: who recorded it is not kept.
  def down
    create_table :exit_events do |t|
      t.references :employee, null: false, foreign_key: true
      t.string :kind, null: false
      t.date :last_working_day
      t.boolean :let_go, null: false, default: false
      t.text :note
      t.references :cancels, foreign_key: { to_table: :exit_events }, index: { unique: true }
      t.references :recorded_by, null: false, foreign_key: { to_table: :users }
      t.date :recorded_on, null: false
      t.datetime :created_at, null: false

      t.check_constraint "kind IN ('recorded', 'cancelled')", name: "exit_event_kind_allowed"
      t.check_constraint "(kind = 'recorded' AND last_working_day IS NOT NULL AND cancels_id IS NULL) OR " \
                         "(kind = 'cancelled' AND last_working_day IS NULL AND cancels_id IS NOT NULL)",
                         name: "exit_event_fields_match_kind"
    end
    execute <<~SQL
      INSERT INTO exit_events (employee_id, kind, last_working_day, let_go, recorded_by_id, recorded_on, created_at)
      SELECT id, 'recorded', last_working_day, 0, (SELECT MIN(id) FROM users), last_working_day, CURRENT_TIMESTAMP
      FROM employees WHERE last_working_day IS NOT NULL ORDER BY id
    SQL
    execute <<~SQL
      CREATE TRIGGER exit_events_never_updated BEFORE UPDATE ON exit_events
      BEGIN SELECT RAISE(ABORT, 'exit events are only ever added: they cannot be changed'); END
    SQL
    execute <<~SQL
      CREATE TRIGGER exit_events_never_deleted BEFORE DELETE ON exit_events
      BEGIN SELECT RAISE(ABORT, 'exit events are only ever added: they cannot be deleted'); END
    SQL
    execute <<~SQL
      CREATE TRIGGER exit_events_cancel_a_recorded_exit BEFORE INSERT ON exit_events
      WHEN NEW.kind = 'cancelled' AND NOT EXISTS (
        SELECT 1 FROM exit_events r
        WHERE r.id = NEW.cancels_id AND r.kind = 'recorded' AND r.employee_id = NEW.employee_id
      )
      BEGIN SELECT RAISE(ABORT, 'a cancellation must point to a recorded exit of the same person'); END
    SQL
    execute <<~SQL
      CREATE VIEW current_exits AS
      SELECT e.id AS exit_event_id, e.employee_id, e.last_working_day, e.let_go, e.note,
             e.recorded_by_id, e.recorded_on
      FROM exit_events e
      WHERE e.kind = 'recorded'
        AND NOT EXISTS (SELECT 1 FROM exit_events c WHERE c.cancels_id = e.id)
    SQL

    remove_index :employees, :last_working_day
    remove_column :employees, :last_working_day
  end
end
