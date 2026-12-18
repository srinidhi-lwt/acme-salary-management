# For tables whose rows are only ever added, never changed or deleted.
# Rails treats saved rows as read-only, and two database triggers refuse
# any UPDATE or DELETE, even from outside the app. The migrations create
# the triggers from guard_sql; the sample data reset lifts them only to
# wipe and reseed.
module AppendOnly
  extend ActiveSupport::Concern

  class_methods do
    def guard_sql
      [ guard_trigger("updated", "UPDATE", "changed"), guard_trigger("deleted", "DELETE", "deleted") ]
    end

    def guard_triggers = %w[updated deleted].map { |action| "#{table_name}_never_#{action}" }

    def without_guard
      guard_triggers.each { |name| connection.execute("DROP TRIGGER IF EXISTS #{name}") }
      yield
    ensure
      guard_sql.each { |sql| connection.execute(sql) }
    end

    private

    def guard_trigger(action, statement, verb)
      "CREATE TRIGGER #{table_name}_never_#{action} BEFORE #{statement} ON #{table_name} " \
        "BEGIN SELECT RAISE(ABORT, '#{table_name.humanize(capitalize: false)} are only ever added: they cannot be #{verb}'); END"
    end
  end

  # Saved rows are never changed or destroyed.
  def readonly? = persisted? || super
end
