# A raise line remembers the review cycle that gave it. Empty for every
# other line (joining, corrections, ad hoc changes), for now.
#
# Added with a plain ALTER TABLE so salary history keeps its triggers and
# the current_salaries view: Rails would otherwise rebuild the table.
class LinkSalaryLinesToReviewCycles < ActiveRecord::Migration[8.1]
  def up
    execute "ALTER TABLE salary_histories ADD COLUMN review_cycle_id integer REFERENCES review_cycles (id)"
    add_index :salary_histories, :review_cycle_id
  end

  # SQLite can't drop a column that points to another table, so Rails
  # rebuilds the table: the view and triggers are kept aside and put back.
  def down
    kept = select_rows(<<~SQL.squish).map(&:first)
      SELECT sql FROM sqlite_master
      WHERE sql IS NOT NULL AND type IN ('trigger', 'view')
        AND (tbl_name = 'salary_histories' OR name = 'current_salaries')
    SQL
    names = select_rows(<<~SQL.squish)
      SELECT type, name FROM sqlite_master
      WHERE type IN ('trigger', 'view') AND (tbl_name = 'salary_histories' OR name = 'current_salaries')
    SQL
    names.each { |type, name| execute "DROP #{type.upcase} #{name}" }
    remove_index :salary_histories, :review_cycle_id
    remove_column :salary_histories, :review_cycle_id
    kept.each { |sql| execute sql }
  end
end
