# Raise rules are set as a default plus exceptions, and applied together:
#   - raise_rule_batches: one per Apply on the Raise rules page: who, when;
#   - raise_rule_lines: that Apply's lines, in order, as HR typed them: the
#     default (one line per rating, every country and department) and each
#     exception (some ratings, countries and departments). Later lines win;
#   - raise_rules: one row per country, department and rating that the
#     Apply changed, pointing at its batch and the line that set it.
# All three are only ever added to. raise_rules had no rows yet, so it is
# rebuilt with the two new columns rather than altered.
class GroupRaiseRulesIntoBatches < ActiveRecord::Migration[8.1]
  ONLY_ADDED = %w[raise_rule_batches raise_rule_lines raise_rules].freeze

  def up
    drop_table :raise_rules

    create_table :raise_rule_batches do |t|
      t.references :review_cycle, null: false, foreign_key: true
      t.references :created_by, null: false, foreign_key: { to_table: :users }
      t.datetime :created_at, null: false
    end

    create_table :raise_rule_lines do |t|
      t.references :raise_rule_batch, null: false, foreign_key: true, index: false
      t.integer :position, null: false
      t.string :kind, null: false
      # JSON lists of ids; an empty country or department list means "every".
      t.text :rating_level_ids, null: false
      t.text :country_ids, null: false
      t.text :department_ids, null: false
      t.decimal :raise_percent, precision: 5, scale: 2, null: false
      t.decimal :promotion_extra_percent, precision: 5, scale: 2
      t.datetime :created_at, null: false
      t.index %i[raise_rule_batch_id position], unique: true
      t.check_constraint "kind IN ('default', 'exception')", name: "raise_rule_line_kind_allowed"
      t.check_constraint "json_valid(rating_level_ids) AND json_valid(country_ids) AND json_valid(department_ids)",
                         name: "raise_rule_line_lists_are_json"
      t.check_constraint "raise_percent BETWEEN 0 AND 100", name: "raise_rule_line_raise_in_range"
      t.check_constraint "promotion_extra_percent IS NULL OR promotion_extra_percent BETWEEN 0 AND 100",
                         name: "raise_rule_line_promotion_in_range"
    end

    create_raise_rules(with_batches: true)
    ONLY_ADDED.each { |table| guard_sql(table).each { |sql| execute sql } }
  end

  def down
    drop_table :raise_rules
    drop_table :raise_rule_lines
    drop_table :raise_rule_batches
    create_raise_rules(with_batches: false)
    guard_sql("raise_rules").each { |sql| execute sql }
  end

  private

  def create_raise_rules(with_batches:)
    create_table :raise_rules do |t|
      t.references :review_cycle, null: false, foreign_key: true, index: false
      t.references :country, null: false, foreign_key: true
      t.references :department, null: false, foreign_key: true
      t.references :rating_level, null: false, foreign_key: true
      t.decimal :raise_percent, precision: 5, scale: 2, null: false
      t.decimal :promotion_extra_percent, precision: 5, scale: 2
      if with_batches
        t.references :raise_rule_batch, null: false, foreign_key: true
        t.references :raise_rule_line, null: false, foreign_key: true
      else
        t.references :created_by, null: false, foreign_key: { to_table: :users }
      end
      t.datetime :created_at, null: false
      t.index %i[review_cycle_id country_id department_id rating_level_id], name: "index_raise_rules_on_combination"
      t.check_constraint "raise_percent BETWEEN 0 AND 100", name: "raise_percent_in_range"
      t.check_constraint "promotion_extra_percent IS NULL OR promotion_extra_percent BETWEEN 0 AND 100",
                         name: "promotion_extra_percent_in_range"
    end
  end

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
