# Adjustment is gone: a correction covers it. Old adjustment lines become
# corrections, keeping their pay, dates and notes, and the database refuses
# the old word from now on. This is the one time saved lines are relabelled,
# so the guard is lifted only here, inside this migration's transaction.
class CorrectionsCoverAdjustments < ActiveRecord::Migration[8.1]
  def up
    execute <<~SQL
      ALTER TABLE salary_histories DISABLE TRIGGER salary_histories_never_updated;
      UPDATE salary_histories SET reason = 'correction' WHERE reason = 'adjustment';
      ALTER TABLE salary_histories ENABLE TRIGGER salary_histories_never_updated;
      ALTER TABLE salary_histories DROP CONSTRAINT reason_allowed;
      ALTER TABLE salary_histories ADD CONSTRAINT reason_allowed
        CHECK (reason IN ('joining', 'annual_raise', 'promotion', 'correction'));
    SQL
  end

  def down
    raise ActiveRecord::IrreversibleMigration
  end
end
