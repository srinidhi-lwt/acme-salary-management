class ApplicationController < ActionController::API
  private

  # There is no sign-in yet, so the app acts as the first HR user. Every
  # change is still recorded against a real user, ready for sign-in later.
  def current_user
    @current_user ||= User.order(:id).first or raise "No users: run bin/rails db:seed"
  end

  # A download that opens in Excel, named with today's date.
  def send_spreadsheet(name, headings, rows)
    send_data Spreadsheet.build(headings, rows), type: "text/csv; charset=utf-8", filename: "#{name}-#{Date.current.iso8601}.csv"
  end

  # Only plain values: anything else (an array, a hash) is treated as missing.
  def text(key) = params[key].is_a?(String) ? params[key] : nil

  # A YYYY-MM-DD date; anything else is treated as missing.
  def date(key)
    Date.iso8601(text(key).to_s)
  rescue Date::Error
    nil
  end
end
