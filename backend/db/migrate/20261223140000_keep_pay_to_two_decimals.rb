# Pay, bonuses and RSU grants are kept exactly, to 2 decimals: a 14% raise
# on 12,345 is 14,073.30, not rounded to a whole unit or a thousand.
#
# SQLite changes a column's type by rebuilding the table, so the view and
# triggers on salary history are kept aside and put back afterwards.
class KeepPayToTwoDecimals < ActiveRecord::Migration[8.1]
  COLUMNS = %i[annual_salary bonus_amount rsu_grant_value].freeze

  def up
    with_view_and_triggers_kept do
      COLUMNS.each { |column| change_column :salary_histories, column, :decimal, precision: 14, scale: 2 }
      change_column_null :salary_histories, :annual_salary, false
    end
  end

  def down
    with_view_and_triggers_kept do
      COLUMNS.each { |column| change_column :salary_histories, column, :integer }
      change_column_null :salary_histories, :annual_salary, false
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
