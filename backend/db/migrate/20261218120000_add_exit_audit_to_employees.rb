# Who recorded someone's exit, on which day, and an optional note. Set
# together with the last working day (exited_on), never without it.
class AddExitAuditToEmployees < ActiveRecord::Migration[8.1]
  def up
    add_reference :employees, :exit_recorded_by, foreign_key: { to_table: :users }
    add_column :employees, :exit_recorded_on, :date
    add_column :employees, :exit_note, :text
    credit_existing_exits

    add_check_constraint :employees,
                         "(exited_on IS NULL) = (exit_recorded_by_id IS NULL) AND (exited_on IS NULL) = (exit_recorded_on IS NULL)",
                         name: "exit_recorded_with_exit_date"
  end

  def down
    remove_check_constraint :employees, name: "exit_recorded_with_exit_date"
    remove_column :employees, :exit_note
    remove_column :employees, :exit_recorded_on
    remove_reference :employees, :exit_recorded_by, foreign_key: { to_table: :users }
  end

  private

  # Exits saved before this are credited to the first user, on the exit date;
  # a full reseed spreads them across the HR team.
  def credit_existing_exits
    return if select_value("SELECT COUNT(*) FROM employees WHERE exited_on IS NOT NULL").to_i.zero?

    first_user = select_value("SELECT id FROM users ORDER BY id LIMIT 1")
    raise "Load the users first: bin/rails runner 'ReferenceData.load!'" unless first_user

    execute <<~SQL
      UPDATE employees SET exit_recorded_by_id = #{Integer(first_user)}, exit_recorded_on = exited_on
      WHERE exited_on IS NOT NULL
    SQL
  end
end
