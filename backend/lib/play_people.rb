# Twenty hand-picked people, in India and the United States and in four
# departments (Design, Engineering, Product, Sales), to try the app with
# (SEED_SET=play bin/rails db:seed). Only those two countries and four
# departments are loaded for this set. Each case in a raise round is here
# at least once, for FY 2026–27:
#   - a full raise, four promotions (ratings 8 to 10);
#   - a half raise: Arjun Das joined 1 Jul 2026, 6 to 12 months before;
#   - the lowest rating, 6, once in each country;
#   - left out: two contractors, one on notice, one who joined under
#     6 months before the raise, one who has left.
# Each gets a full history from joining: ratings in earlier cycles are
# drawn at random, with no earlier promotions, so a promotion now always
# has a title to move up to.
module PlayPeople
  # Only two rounds: FY 2025–26 (published, with its rules) and FY 2026–27
  # (the draft to set rules for and publish). Earlier raises have no round.
  ROUNDS_FROM = 2025

  # The countries and departments loaded for this set.
  COUNTRIES = %w[IN US].freeze
  DEPARTMENTS = %w[Design Engineering Product Sales].freeze

  # name, country, department, starting level, salary on joining, joined on,
  # then: rating and promoted in FY 2026–27, contractor, last working day.
  # Ratings by employee code are in db/performance_ratings.csv.
  LIST = [
    { name: "Aarav Sharma", country: "IN", department: "Engineering", level: 1, salary: 900_000, joined_on: "2021-06-14", rating: 9 },
    { name: "Priya Nair", country: "IN", department: "Sales", level: 1, salary: 700_000, joined_on: "2022-02-07", rating: 8, promoted: true },
    { name: "Rohan Mehta", country: "IN", department: "Design", level: 2, salary: 600_000, joined_on: "2019-09-02", rating: 7 },
    { name: "Kavya Iyer", country: "IN", department: "Product", level: 2, salary: 1_400_000, joined_on: "2018-04-16", rating: 10,
      promoted: true },
    { name: "Arjun Das", country: "IN", department: "Engineering", level: 1, salary: 800_000, joined_on: "2026-07-01", rating: 10,
      promoted: true },
    { name: "Emily Carter", country: "US", department: "Engineering", level: 2, salary: 105_000, joined_on: "2020-03-09", rating: 8 },
    { name: "Jacob Miller", country: "US", department: "Sales", level: 1, salary: 72_000, joined_on: "2021-10-04", rating: 6 },
    { name: "Olivia Brown", country: "US", department: "Sales", level: 2, salary: 80_000, joined_on: "2022-05-16", rating: 9 },
    { name: "Noah Wilson", country: "US", department: "Engineering", level: 2, salary: 100_000, joined_on: "2023-01-09", contractor: true },
    { name: "Ananya Rao", country: "IN", department: "Product", level: 1, salary: 1_000_000, joined_on: "2020-11-02", rating: 7 },
    { name: "Sophia Davis", country: "US", department: "Design", level: 2, salary: 95_000, joined_on: "2021-03-15", rating: 10 },
    { name: "Vikram Singh", country: "IN", department: "Engineering", level: 2, salary: 1_600_000, joined_on: "2019-07-01", rating: 8,
      last_working_day: "2027-04-15" },
    { name: "Michael Johnson", country: "US", department: "Engineering", level: 2, salary: 120_000, joined_on: "2020-08-03", rating: 8 },
    { name: "Neha Gupta", country: "IN", department: "Design", level: 1, salary: 650_000, joined_on: "2022-09-12", rating: 9, promoted: true },
    { name: "Daniel Garcia", country: "US", department: "Sales", level: 1, salary: 65_000, joined_on: "2026-11-02", rating: 8 },
    { name: "Ava Thompson", country: "US", department: "Product", level: 2, salary: 110_000, joined_on: "2021-01-18", rating: 8 },
    { name: "Ishaan Patel", country: "IN", department: "Sales", level: 1, salary: 550_000, joined_on: "2023-04-03", rating: 6 },
    { name: "James Anderson", country: "US", department: "Engineering", level: 1, salary: 90_000, joined_on: "2022-03-07",
      last_working_day: "2026-06-30" },
    { name: "Sneha Reddy", country: "IN", department: "Engineering", level: 2, salary: 1_500_000, joined_on: "2020-05-11", rating: 9 },
    { name: "Rahul Verma", country: "IN", department: "Product", level: 1, salary: 900_000, joined_on: "2024-02-05", contractor: true }
  ].map { |person| person.merge(joined_on: Date.iso8601(person[:joined_on]), last_working_day: person[:last_working_day] && Date.iso8601(person[:last_working_day])) }.freeze
end
