# An RSU grant is an amount in the person's currency (e.g. ₹1,00,00,000),
# not a percent of salary. A rule line now keeps one amount per country
# (country id => amount, as JSON; none = no RSU); each rule keeps the amount
# for its country. Raw SQL keeps the tables' never-updated/deleted triggers.
class GrantRsusAsAmounts < ActiveRecord::Migration[8.1]
  def up
    execute <<~SQL
      ALTER TABLE raise_rule_lines ADD COLUMN rsu_amounts text DEFAULT '{}' NOT NULL
        CONSTRAINT raise_rule_line_rsu_amounts_are_json CHECK (json_valid(rsu_amounts) AND json_type(rsu_amounts) = 'object')
    SQL
    execute "ALTER TABLE raise_rule_lines DROP COLUMN rsu_percent"
    execute <<~SQL
      ALTER TABLE raise_rules ADD COLUMN rsu_amount decimal(14,2) DEFAULT 0 NOT NULL
        CONSTRAINT raise_rule_rsu_amount_not_negative CHECK (rsu_amount >= 0)
    SQL
    execute "ALTER TABLE raise_rules DROP COLUMN rsu_percent"
  end

  def down
    execute "ALTER TABLE raise_rule_lines DROP COLUMN rsu_amounts"
    execute <<~SQL
      ALTER TABLE raise_rule_lines ADD COLUMN rsu_percent decimal(5,2) DEFAULT 0 NOT NULL
        CONSTRAINT raise_rule_line_rsu_in_range CHECK (rsu_percent BETWEEN 0 AND 100)
    SQL
    execute "ALTER TABLE raise_rules DROP COLUMN rsu_amount"
    execute <<~SQL
      ALTER TABLE raise_rules ADD COLUMN rsu_percent decimal(5,2) DEFAULT 0 NOT NULL
        CONSTRAINT raise_rule_rsu_in_range CHECK (rsu_percent BETWEEN 0 AND 100)
    SQL
  end
end
