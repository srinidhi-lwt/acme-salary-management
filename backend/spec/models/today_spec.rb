require "rails_helper"

# "Today" is India's date everywhere: in the app and in the database view of
# today's salaries, so a raise dated 1 Apr starts at midnight IST.
RSpec.describe "Today" do
  it "is India's date in the app" do
    expect(Time.zone.name).to eq("Asia/Kolkata")
    expect(Date.current).to eq(Time.now.utc.in_time_zone("Asia/Kolkata").to_date)
  end

  it "is the same date in the database view of today's salaries" do
    view = ActiveRecord::Base.connection.select_value("SELECT sql FROM sqlite_master WHERE name = 'current_salaries'")
    today = ActiveRecord::Base.connection.select_value("SELECT date('now', '+330 minutes')")

    expect(view.scan("date('now', '+330 minutes')").size).to eq(2)
    expect(view).not_to match(/date\('now'\)/)
    expect(today).to eq(Date.current.iso8601)
  end
end
