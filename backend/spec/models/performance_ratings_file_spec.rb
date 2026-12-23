require "rails_helper"

RSpec.describe PerformanceRatingsFile do
  it "holds the 20 play people's FY 2026–27 ratings, by their codes" do
    rows = described_class.new.rows
    expected = PlayPeople::LIST.each_with_index.filter_map do |p, i|
      [ format("ACM-%05d", i + 1), p[:name], p[:rating], p[:promoted] || false ] if p[:rating]
    end

    expect(rows.map(&:cycle).uniq).to eq([ "FY 2026–27" ])
    expect(rows.map { |r| [ r.employee_code, r.full_name, r.rating, r.promoted ] }).to eq(expected)
  end

  it "reads nothing from a missing file" do
    expect(described_class.new(Rails.root.join("tmp/no-such.csv")).rows).to eq([])
  end
end
