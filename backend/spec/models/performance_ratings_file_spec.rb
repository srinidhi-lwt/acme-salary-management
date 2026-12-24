require "rails_helper"

RSpec.describe PerformanceRatingsFile do
  it "holds the 20 play people's ratings from FY 2023–24, and FY 2026–27's as the play list says" do
    rows = described_class.new.rows
    expected = PlayPeople::LIST.each_with_index.filter_map do |p, i|
      [ format("ACM-%05d", i + 1), p[:name], p[:rating], p[:promoted] || false ] if p[:rating]
    end

    expect(rows.map(&:cycle).uniq).to eq([ "FY 2023–24", "FY 2024–25", "FY 2025–26", "FY 2026–27" ])
    latest = rows.select { |r| r.cycle == "FY 2026–27" }
    expect(latest.map { |r| [ r.employee_code, r.full_name, r.rating, r.promoted ] }).to eq(expected)
  end

  it "rates only people employed in each past cycle, promoting only at 8 or more" do
    rows = described_class.new.rows
    expect(rows.group_by(&:cycle).transform_values(&:size)).to eq("FY 2023–24" => 16, "FY 2024–25" => 15, "FY 2025–26" => 16,
                                                                  "FY 2026–27" => 17)
    # Liam Tremblay has no FY 2024–25 rating: he counts as 6.
    expect(rows.select { |r| r.cycle == "FY 2024–25" }.map(&:full_name)).not_to include("Liam Tremblay")
    expect(rows.select(&:promoted).map(&:rating)).to all(be >= 8)
    joined = PlayPeople::LIST.to_h { |p| [ p[:name], p[:joined_on] ] }
    rows.each { |r| expect(joined.fetch(r.full_name)).to be < Date.new(Integer(r.cycle[3, 4]) + 1, 3, 31) }
  end

  it "reads nothing from a missing file" do
    expect(described_class.new(Rails.root.join("tmp/no-such.csv")).rows).to eq([])
  end
end
