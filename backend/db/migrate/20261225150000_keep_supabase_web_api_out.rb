# Supabase also offers every table in the public schema through its own web
# API to anyone holding its public key. The app never uses that API: Rails
# talks to Postgres directly, as the owner of the tables. So every table has
# row-level security with no rule that lets anyone in (the owner is not
# held back), today's-salary view checks the caller's own rights, and
# Supabase's web roles hold no rights at all. Locally those roles don't exist.
class KeepSupabaseWebApiOut < ActiveRecord::Migration[8.1]
  def up
    select_values("SELECT tablename FROM pg_tables WHERE schemaname = 'public'").each do |table|
      execute "ALTER TABLE #{quote_table_name(table)} ENABLE ROW LEVEL SECURITY"
    end
    execute "ALTER VIEW current_salaries SET (security_invoker = true)"
    execute <<~SQL
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
          REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
          REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
          ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
          ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
          ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
        END IF;
      END
      $$;
    SQL
  end

  def down
    raise ActiveRecord::IrreversibleMigration
  end
end
