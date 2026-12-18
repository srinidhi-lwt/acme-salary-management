# Fixed lists the HR Manager picks from. Keeping them fixed means
# "Sr. Engineer" and "Senior Engineer" can never split a statistic.
module Catalog
  Country = Data.define(:code, :name, :currency)

  COUNTRIES = [
    Country.new("IN", "India", "INR"),
    Country.new("US", "United States", "USD"),
    Country.new("GB", "United Kingdom", "GBP"),
    Country.new("DE", "Germany", "EUR"),
    Country.new("CA", "Canada", "CAD"),
    Country.new("SG", "Singapore", "SGD")
  ].index_by(&:code).freeze

  # Job titles per department, from most junior to most senior.
  # The order is the promotion path.
  JOB_TITLES = {
    "Engineering" => [ "Software Engineer", "Senior Software Engineer", "Lead Engineer", "Engineering Manager" ],
    "Product" => [ "Associate Product Manager", "Product Manager", "Senior Product Manager" ],
    "Design" => [ "Product Designer", "Senior Product Designer", "Design Lead" ],
    "Sales" => [ "Sales Executive", "Account Manager", "Sales Manager" ],
    "Marketing" => [ "Marketing Executive", "Marketing Manager" ],
    "Operations" => [ "Operations Associate", "Operations Manager" ],
    "People" => [ "HR Associate", "HR Manager" ],
    "Finance" => [ "Accountant", "Finance Manager" ]
  }.freeze

  DEPARTMENTS = JOB_TITLES.keys.freeze
  EMPLOYMENT_TYPES = %w[full_time contractor].freeze

  def self.country(code) = COUNTRIES[code]
  def self.job_titles_for(department) = JOB_TITLES.fetch(department, [])
end
