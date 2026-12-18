# Exits as append-only events: recording an exit adds a "recorded" row;
# cancelling it adds a "cancelled" row that points to it. Rows are never
# changed or deleted; the database itself refuses (triggers below).
class CreateExitEvents < ActiveRecord::Migration[8.1]
  def up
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

    # The same guard SQL lives in ExitEvent.guard_sql (app/models/concerns/append_only.rb), for the sample-data reset.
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

    # Each person's current exit: their recorded exit that no row cancels.
    execute <<~SQL
      CREATE VIEW current_exits AS
      SELECT e.id AS exit_event_id, e.employee_id, e.last_working_day, e.let_go, e.note,
             e.recorded_by_id, e.recorded_on
      FROM exit_events e
      WHERE e.kind = 'recorded'
        AND NOT EXISTS (SELECT 1 FROM exit_events c WHERE c.cancels_id = e.id)
    SQL
  end

  def down
    execute "DROP VIEW current_exits"
    drop_table :exit_events # its triggers go with it
  end
end
