# The audit trail: every salary history line names the user who recorded
# it, and, once a newer line replaces it, the user who replaced it.
class AddWhoToSalaryHistories < ActiveRecord::Migration[8.1]
  def up
    add_reference :salary_histories, :recorded_by, foreign_key: { to_table: :users }
    add_reference :salary_histories, :edited_by, foreign_key: { to_table: :users }
    credit_existing_lines
    change_column_null :salary_histories, :recorded_by_id, false

    # Like edited on: empty on the current line, always set once replaced.
    add_check_constraint :salary_histories, "(edited_on IS NULL) = (edited_by_id IS NULL)",
                         name: "edited_by_matches_edited_on"
  end

  def down
    remove_check_constraint :salary_histories, name: "edited_by_matches_edited_on"
    remove_reference :salary_histories, :edited_by, foreign_key: { to_table: :users }
    remove_reference :salary_histories, :recorded_by, foreign_key: { to_table: :users }
  end

  private

  # Lines saved before the audit trail existed are credited to the first
  # user; a full reseed spreads them across the HR team.
  def credit_existing_lines
    return if select_value("SELECT COUNT(*) FROM salary_histories").to_i.zero?

    first_user = select_value("SELECT id FROM users ORDER BY id LIMIT 1")
    raise "Load the users first: bin/rails runner 'ReferenceData.load!'" unless first_user

    execute "UPDATE salary_histories SET recorded_by_id = #{Integer(first_user)}"
    execute "UPDATE salary_histories SET edited_by_id = #{Integer(first_user)} WHERE edited_on IS NOT NULL"
  end
end
