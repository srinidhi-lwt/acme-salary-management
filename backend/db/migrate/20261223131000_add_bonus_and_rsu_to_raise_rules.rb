# A rule also sets the year-end bonus and RSU grant, each as a percent of
# the yearly salary before the raise. 0 means none; a bonus or RSU only
# comes with a raise (checked by the model). Added with plain ALTER TABLE
# so the only-ever-added triggers stay; existing rows get 0.
class AddBonusAndRsuToRaiseRules < ActiveRecord::Migration[8.1]
  TABLES = { "raise_rule_lines" => "raise_rule_line", "raise_rules" => "raise_rule" }.freeze

  def up
    TABLES.each do |table, prefix|
      %w[bonus rsu].each do |kind|
        execute "ALTER TABLE #{table} ADD COLUMN #{kind}_percent decimal(5,2) DEFAULT 0 NOT NULL " \
                "CONSTRAINT #{prefix}_#{kind}_in_range CHECK (#{kind}_percent BETWEEN 0 AND 100)"
      end
    end
  end

  def down
    TABLES.each_key do |table|
      remove_column table, :rsu_percent
      remove_column table, :bonus_percent
    end
  end
end
