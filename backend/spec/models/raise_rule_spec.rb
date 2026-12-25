require "rails_helper"

RSpec.describe RaiseRule do
  it "is in force until a later row for the same cycle, country, department and rating" do
    first = create(:raise_rule, raise_percent: 14)
    other = create(:raise_rule, raise_rule_batch: first.raise_rule_batch, rating_level: create(:rating_level, score: 7, label: "Met some expectations"),
                                promotion_extra_percent: nil)
    later = create(:raise_rule, raise_rule_batch: first.raise_rule_batch, raise_percent: 15)

    expect(described_class.current).to contain_exactly(other, later)
  end

  it "is never changed or deleted" do
    rule = create(:raise_rule)

    expect(rule).to be_readonly
    expect { in_savepoint { described_class.update_all(raise_percent: 1) } }.to raise_error(ActiveRecord::StatementInvalid, /cannot be changed/)
    expect { in_savepoint { described_class.delete_all } }.to raise_error(ActiveRecord::StatementInvalid, /cannot be deleted/)
    expect { in_savepoint { RaiseRuleLine.delete_all } }.to raise_error(ActiveRecord::StatementInvalid, /cannot be deleted/)
    expect { in_savepoint { RaiseRuleBatch.update_all(created_at: Time.current) } }.to raise_error(ActiveRecord::StatementInvalid, /cannot be changed/)
    # Nor wiped in one go, which skips row-by-row checks.
    expect { in_savepoint { described_class.connection.execute("TRUNCATE raise_rules") } }
      .to raise_error(ActiveRecord::StatementInvalid, /cannot be deleted/)
  end
end
