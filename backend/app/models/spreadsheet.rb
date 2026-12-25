# A list as a CSV file that Excel opens straight away: a UTF-8 mark so names
# and symbols read right, and text that Excel would run as a formula made
# plain. Amounts are plain numbers, so they can be added up.
module Spreadsheet
  BOM = "\uFEFF".freeze
  FORMULA_START = /\A[=+\-@\t\r]/

  # headings: the first row; rows: an array of values for each row after.
  def self.build(headings, rows)
    BOM + [ headings, *rows ].map { |row| row.map { |value| cell(value) }.join(",") + "\r\n" }.join
  end

  def self.cell(value)
    # Whole amounts without a stray .0.
    return (value % 1).zero? ? value.to_i.to_s : value.to_s if value.is_a?(Numeric)

    text = value.to_s
    text = "'#{text}" if text.match?(FORMULA_START)
    text.match?(/[",\r\n]/) ? "\"#{text.gsub('"', '""')}\"" : text
  end
end
