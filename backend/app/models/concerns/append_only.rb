# For tables whose rows are only ever added, never changed or deleted.
# Rails treats saved rows as read-only, and database triggers refuse any
# UPDATE, DELETE or TRUNCATE, even from outside the app (see the Postgres
# baseline migration). The sample data reset lifts them only to wipe and
# reseed, inside its transaction.
module AppendOnly
  extend ActiveSupport::Concern

  class_methods do
    def guard_triggers = %w[updated deleted truncated].map { |action| "#{table_name}_never_#{action}" }

    def without_guard
      guard_triggers.each { |name| connection.execute("ALTER TABLE #{table_name} DISABLE TRIGGER #{name}") }
      yield
    ensure
      guard_triggers.each { |name| connection.execute("ALTER TABLE #{table_name} ENABLE TRIGGER #{name}") }
    end
  end

  # Saved rows are never changed or destroyed.
  def readonly? = persisted? || super
end
