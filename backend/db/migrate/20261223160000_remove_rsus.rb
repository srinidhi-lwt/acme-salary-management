# RSUs are out for now: salary first, RSUs later. Drops the RSU grant from
# salary lines and the RSU amounts from raise rules. The bonus stays.
#
# The salary table is rebuilt (its RSU check names the column), so its view
# and triggers are kept aside and put back; the rule tables drop the column
# in place, keeping their triggers.
class RemoveRsus < ActiveRecord::Migration[8.1]
  RSU_CHECK = "rsu_grant_value IS NULL OR (rsu_grant_value > 0 AND (reason = 'joining' OR review_cycle_id IS NOT NULL))"

  def up
    with_view_and_triggers_kept do
      remove_check_constraint :salary_histories, name: "rsu_on_joining_or_year_end"
      remove_column :salary_histories, :rsu_grant_value
    end
    execute "ALTER TABLE raise_rules DROP COLUMN rsu_amount"
    execute "ALTER TABLE raise_rule_lines DROP COLUMN rsu_amounts"
  end

  def down
    execute <<~SQL
      ALTER TABLE raise_rule_lines ADD COLUMN rsu_amounts text DEFAULT '{}' NOT NULL
        CONSTRAINT raise_rule_line_rsu_amounts_are_json CHECK (json_valid(rsu_amounts) AND json_type(rsu_amounts) = 'object')
    SQL
    execute <<~SQL
      ALTER TABLE raise_rules ADD COLUMN rsu_amount decimal(14,2) DEFAULT 0 NOT NULL
        CONSTRAINT raise_rule_rsu_amount_not_negative CHECK (rsu_amount >= 0)
    SQL
    with_view_and_triggers_kept do
      add_column :salary_histories, :rsu_grant_value, :decimal, precision: 14, scale: 2
      add_check_constraint :salary_histories, RSU_CHECK, name: "rsu_on_joining_or_year_end"
    end
  end

  private

  def with_view_and_triggers_kept
    where = "WHERE sql IS NOT NULL AND type IN ('trigger', 'view') " \
            "AND (tbl_name = 'salary_histories' OR name = 'current_salaries')"
    kept = select_rows("SELECT type, name, sql FROM sqlite_master #{where}")
    kept.each { |type, name, _| execute "DROP #{type.upcase} #{name}" }
    yield
    kept.each { |_, _, sql| execute sql }
  end
end
