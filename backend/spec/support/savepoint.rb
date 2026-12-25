# Postgres stops the whole transaction after one failed statement. Each
# test runs in a transaction, so an attempt the database is meant to refuse
# goes in its own savepoint; the test can carry on after it.
module Savepoint
  def in_savepoint(&) = ActiveRecord::Base.transaction(requires_new: true, &)
end

RSpec.configure { |config| config.include Savepoint }
