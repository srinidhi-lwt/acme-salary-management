# A salary line can also carry a one-time cash bonus and an RSU grant, both
# in the line's currency and never added to the yearly salary:
#   - on a joining line (a joining bonus, a joining grant);
#   - on a year-end line, which notes its review cycle.
# The RSU grant is a value, granted on the line's date; each grant stands
# alone, and a person's RSUs are the sum of their grants. Vesting is
# Payroll's, not ours. Empty means none.
#
# Added with a plain ALTER TABLE so salary history keeps its triggers and
# the current_salaries view: Rails would otherwise rebuild the table.
class AddBonusAndRsuToSalaryLines < ActiveRecord::Migration[8.1]
  ONLY_ON = "(reason = 'joining' OR review_cycle_id IS NOT NULL)".freeze

  def up
    execute "ALTER TABLE salary_histories ADD COLUMN bonus_amount integer " \
            "CONSTRAINT bonus_on_joining_or_year_end CHECK (bonus_amount IS NULL OR (bonus_amount > 0 AND #{ONLY_ON}))"
    execute "ALTER TABLE salary_histories ADD COLUMN rsu_grant_value integer " \
            "CONSTRAINT rsu_on_joining_or_year_end CHECK (rsu_grant_value IS NULL OR (rsu_grant_value > 0 AND #{ONLY_ON}))"
  end

  # Neither column points to another table, so SQLite drops them in place.
  def down
    remove_column :salary_histories, :rsu_grant_value
    remove_column :salary_histories, :bonus_amount
  end
end
