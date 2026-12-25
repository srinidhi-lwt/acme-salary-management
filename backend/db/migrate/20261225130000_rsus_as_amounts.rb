# RSUs are a fixed value in one country's money, like variable pay, not a %
# of the yearly salary. A rule line's rsu_percent becomes rsu_amount, set only
# by an override for one country (empty = keep); a rule row holds the amount
# (0 = none). Pay lines already keep RSUs as an amount.
class RsusAsAmounts < ActiveRecord::Migration[8.1]
  def up
    execute "ALTER TABLE raise_rule_lines DROP COLUMN rsu_percent"
    execute "ALTER TABLE raise_rule_lines ADD COLUMN rsu_amount decimal(14,2)"
    execute "ALTER TABLE raise_rules DROP COLUMN rsu_percent"
    execute "ALTER TABLE raise_rules ADD COLUMN rsu_amount decimal(14,2) DEFAULT 0 NOT NULL"
  end

  def down
    execute "ALTER TABLE raise_rule_lines DROP COLUMN rsu_amount"
    execute "ALTER TABLE raise_rule_lines ADD COLUMN rsu_percent decimal(5,2)"
    execute "ALTER TABLE raise_rules DROP COLUMN rsu_amount"
    execute "ALTER TABLE raise_rules ADD COLUMN rsu_percent decimal(5,2) DEFAULT 0 NOT NULL"
  end
end
