require "rails_helper"

RSpec.describe Spreadsheet do
  def lines(*rows) = described_class.build(%w[Name Pay], rows).delete_prefix(described_class::BOM).split("\r\n")

  it "starts with a UTF-8 mark, so Excel reads names and symbols right" do
    expect(described_class.build(%w[Name], []).bytes.first(3)).to eq([ 0xEF, 0xBB, 0xBF ])
  end

  it "keeps amounts as plain numbers: no stray .0, decimals only when there are any" do
    expect(lines([ "Asha", 1_100_000.0 ], [ "Bea", BigDecimal("820000.55") ], [ "Cole", -7.7 ])).to eq([ "Name,Pay", "Asha,1100000", "Bea,820000.55", "Cole,-7.7" ])
  end

  it "quotes commas, quotes and new lines" do
    expect(described_class.cell("Typed 11, not \"12\"")).to eq('"Typed 11, not ""12"""')
  end

  it "never lets text run as a formula" do
    expect(described_class.cell("=HYPERLINK(1)")).to eq("'=HYPERLINK(1)")
    expect(described_class.cell("+91 98")).to eq("'+91 98")
  end

  it "leaves a missing value empty" do
    expect(lines([ "Asha", nil ]).last).to eq("Asha,")
  end
end
