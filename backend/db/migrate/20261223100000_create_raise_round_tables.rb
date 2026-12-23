# The yearly raise round:
#   - rating_levels: the scale, 5 to 10 out of 10 (seeded);
#   - review_cycles: one per April-to-March year, draft until raised (seeded);
#   - performance_reviews: each person's rating and promotion in a cycle, as
#     sent by the Performance management system (seeded, read only);
#   - raise_rules: the raise % for a cycle, country, department and rating,
#     added by HR. Applying a rule adds a row; the latest row for the same
#     cycle, country, department and rating is the rule. Rows are never
#     changed or deleted.
class CreateRaiseRoundTables < ActiveRecord::Migration[8.1]
  ONLY_ADDED = %w[performance_reviews raise_rules].freeze

  def change
    create_table :rating_levels do |t|
      t.integer :score, null: false, index: { unique: true }
      t.integer :out_of, null: false, default: 10
      t.string :label, null: false
      t.timestamps
      t.check_constraint "score BETWEEN 1 AND out_of", name: "rating_score_within_scale"
    end

    create_table :review_cycles do |t|
      t.string :name, null: false, index: { unique: true }
      t.date :starts_on, null: false
      t.date :ends_on, null: false
      t.date :raise_effective_on, null: false
      t.string :status, null: false, default: "draft"
      t.references :created_by, null: false, foreign_key: { to_table: :users }
      t.timestamps
      t.check_constraint "status IN ('draft', 'raised')", name: "review_cycle_status_allowed"
      t.check_constraint "starts_on < ends_on AND ends_on < raise_effective_on", name: "review_cycle_dates_in_order"
    end

    create_table :performance_reviews do |t|
      t.references :review_cycle, null: false, foreign_key: true
      t.references :employee, null: false, foreign_key: true
      t.references :rating_level, null: false, foreign_key: true
      t.boolean :promoted, null: false, default: false
      t.date :rated_on, null: false
      t.datetime :created_at, null: false
      t.index %i[review_cycle_id employee_id], unique: true, name: "index_performance_reviews_one_per_cycle"
    end

    create_table :raise_rules do |t|
      t.references :review_cycle, null: false, foreign_key: true, index: false
      t.references :country, null: false, foreign_key: true
      t.references :department, null: false, foreign_key: true
      t.references :rating_level, null: false, foreign_key: true
      t.decimal :raise_percent, precision: 5, scale: 2, null: false
      t.decimal :promotion_extra_percent, precision: 5, scale: 2
      t.references :created_by, null: false, foreign_key: { to_table: :users }
      t.datetime :created_at, null: false
      t.index %i[review_cycle_id country_id department_id rating_level_id], name: "index_raise_rules_on_combination"
      t.check_constraint "raise_percent BETWEEN 0 AND 100", name: "raise_percent_in_range"
      t.check_constraint "promotion_extra_percent IS NULL OR promotion_extra_percent BETWEEN 0 AND 100",
                         name: "promotion_extra_percent_in_range"
    end

    reversible do |dir|
      dir.up { ONLY_ADDED.each { |table| guard_sql(table).each { |sql| execute sql } } }
      dir.down { ONLY_ADDED.each { |table| %w[updated deleted].each { |a| execute "DROP TRIGGER #{table}_never_#{a}" } } }
    end
  end

  private

  # The same triggers AppendOnly describes, written out so this migration
  # never depends on a model.
  def guard_sql(table)
    words = table.humanize(capitalize: false)
    [ [ "updated", "UPDATE", "changed" ], [ "deleted", "DELETE", "deleted" ] ].map do |action, statement, verb|
      "CREATE TRIGGER #{table}_never_#{action} BEFORE #{statement} ON #{table} " \
        "BEGIN SELECT RAISE(ABORT, '#{words} are only ever added: they cannot be #{verb}'); END"
    end
  end
end
