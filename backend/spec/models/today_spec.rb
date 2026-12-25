require "rails_helper"

# "Today" is India's date everywhere: in the app and in the database view of
# today's salaries, so a raise dated 1 Apr starts at midnight IST.
RSpec.describe "Today" do
  it "is India's date in the app" do
    expect(Time.zone.name).to eq("Asia/Kolkata")
    expect(Date.current).to eq(Time.now.utc.in_time_zone("Asia/Kolkata").to_date)
  end

  it "is the same date in the database view of today's salaries" do
    view = ActiveRecord::Base.connection.select_value("SELECT pg_get_viewdef('current_salaries')")
    today = ActiveRecord::Base.connection.select_value("SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date")

    expect(view.scan("AT TIME ZONE 'Asia/Kolkata'").size).to eq(2)
    expect(view).not_to match(/CURRENT_DATE/i)
    expect(today.to_date).to eq(Date.current)
  end
end
