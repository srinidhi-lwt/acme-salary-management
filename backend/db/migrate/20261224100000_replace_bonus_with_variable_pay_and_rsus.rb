# The year-end bonus % goes: a cycle now gives a raise, a promotion extra,
# variable pay (a fixed amount, in one country's money) and RSUs (a % of the
# yearly salary before the raise).
#
# Rules: a rule line drops bonus_percent and gains rsu_percent and
# variable_pay_amount. A rule override now sets only the parts it names, so
# its raise_percent may be empty ("keep"). Each rule row (one per country,
# department and rating) holds all four parts.
#
# Salary lines: bonus_amount becomes variable_pay_amount (one-time cash, on
# a joining or cycle line), and rsu_amount is added (cycle lines only).
#
# Tables rebuilt to change a column keep their only-ever-added triggers and
# the current_salaries view: they are set aside and put back.
class ReplaceBonusWithVariablePayAndRsus < ActiveRecord::Migration[8.1]
  OLD_BONUS_CHECK = "bonus_amount IS NULL OR (bonus_amount > 0 AND (reason = 'joining' OR review_cycle_id IS NOT NULL))"
  VARIABLE_PAY_CHECK = "variable_pay_amount IS NULL OR " \
                       "(variable_pay_amount > 0 AND (reason = 'joining' OR review_cycle_id IS NOT NULL))"
  RSU_CHECK = "rsu_amount IS NULL OR (rsu_amount > 0 AND review_cycle_id IS NOT NULL)"

  def up
    execute "ALTER TABLE raise_rule_lines DROP COLUMN bonus_percent"
    execute "ALTER TABLE raise_rules DROP COLUMN bonus_percent"
    keeping_triggers_and_views("raise_rule_lines") { change_column_null :raise_rule_lines, :raise_percent, true }
    execute "ALTER TABLE raise_rule_lines ADD COLUMN rsu_percent decimal(5,2) " \
            "CONSTRAINT raise_rule_line_rsu_in_range CHECK (rsu_percent BETWEEN 0 AND 100)"
    execute "ALTER TABLE raise_rule_lines ADD COLUMN variable_pay_amount decimal(14,2) " \
            "CONSTRAINT raise_rule_line_variable_pay_not_negative CHECK (variable_pay_amount >= 0)"
    execute "ALTER TABLE raise_rules ADD COLUMN rsu_percent decimal(5,2) DEFAULT 0 NOT NULL " \
            "CONSTRAINT raise_rule_rsu_in_range CHECK (rsu_percent BETWEEN 0 AND 100)"
    execute "ALTER TABLE raise_rules ADD COLUMN variable_pay_amount decimal(14,2) DEFAULT 0 NOT NULL " \
            "CONSTRAINT raise_rule_variable_pay_not_negative CHECK (variable_pay_amount >= 0)"

    keeping_triggers_and_views("salary_histories") do
      remove_check_constraint :salary_histories, name: "bonus_on_joining_or_year_end"
      rename_column :salary_histories, :bonus_amount, :variable_pay_amount
      add_check_constraint :salary_histories, VARIABLE_PAY_CHECK, name: "variable_pay_on_joining_or_year_end"
      add_column :salary_histories, :rsu_amount, :decimal, precision: 14, scale: 2
      add_check_constraint :salary_histories, RSU_CHECK, name: "rsu_on_year_end"
    end
  end

  def down
    keeping_triggers_and_views("salary_histories") do
      remove_check_constraint :salary_histories, name: "rsu_on_year_end"
      remove_column :salary_histories, :rsu_amount
      remove_check_constraint :salary_histories, name: "variable_pay_on_joining_or_year_end"
      rename_column :salary_histories, :variable_pay_amount, :bonus_amount
      add_check_constraint :salary_histories, OLD_BONUS_CHECK, name: "bonus_on_joining_or_year_end"
    end
    %w[rsu_percent variable_pay_amount].each do |column|
      execute "ALTER TABLE raise_rules DROP COLUMN #{column}"
      execute "ALTER TABLE raise_rule_lines DROP COLUMN #{column}"
    end
    keeping_triggers_and_views("raise_rule_lines") { change_column_null :raise_rule_lines, :raise_percent, false, 0 }
    { "raise_rule_lines" => "raise_rule_line", "raise_rules" => "raise_rule" }.each do |table, prefix|
      execute "ALTER TABLE #{table} ADD COLUMN bonus_percent decimal(5,2) DEFAULT 0 NOT NULL " \
              "CONSTRAINT #{prefix}_bonus_in_range CHECK (bonus_percent BETWEEN 0 AND 100)"
    end
  end

  private

  def keeping_triggers_and_views(table)
    where = "WHERE sql IS NOT NULL AND ((type = 'trigger' AND tbl_name = '#{table}') OR " \
            "(type = 'view' AND name = 'current_salaries' AND '#{table}' = 'salary_histories'))"
    kept = select_rows("SELECT type, name, sql FROM sqlite_master #{where}")
    kept.each { |type, name, _| execute "DROP #{type.upcase} #{name}" }
    yield
    kept.each { |_, _, sql| execute sql }
  end
end
