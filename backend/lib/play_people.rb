# Twenty hand-picked people, across all six countries, to try the app with
# (SEED_SET=play bin/rails db:seed). Each case in a raise round is here at
# least once, for FY 2026–27:
#   - a full raise, three promotions (ratings 8 to 10);
#   - a half raise: Arjun Das joined 1 Jul 2026, 6 to 12 months before;
#   - rated 5: a 0% rule, so no new line;
#   - left out: two contractors, one on notice, one who joined under
#     6 months before the raise, one who has left.
# Each gets a full history from joining: ratings in earlier cycles are
# drawn at random, with no earlier promotions, so a promotion now always
# has a title to move up to.
module PlayPeople
  # Only two rounds: FY 2025–26 (published, with its rules) and FY 2026–27
  # (the draft to set rules for and publish). Earlier raises have no round.
  ROUNDS_FROM = 2025

  # name, country, department, starting level, salary on joining, joined on,
  # then: rating and promoted in FY 2026–27, contractor, last working day,
  # joining bonus and RSU grant.
  LIST = [
    { name: "Aarav Sharma", country: "IN", department: "Engineering", level: 1, salary: 900_000, joined_on: "2021-06-14", rating: 9 },
    { name: "Priya Nair", country: "IN", department: "Sales", level: 1, salary: 700_000, joined_on: "2022-02-07", rating: 8, promoted: true },
    { name: "Rohan Mehta", country: "IN", department: "Operations", level: 2, salary: 600_000, joined_on: "2019-09-02", rating: 7 },
    { name: "Kavya Iyer", country: "IN", department: "Product", level: 2, salary: 1_400_000, joined_on: "2018-04-16", rating: 10,
      promoted: true, joining_bonus: 150_000, joining_rsu: 400_000 },
    { name: "Arjun Das", country: "IN", department: "Engineering", level: 1, salary: 800_000, joined_on: "2026-07-01", rating: 6 },
    { name: "Emily Carter", country: "US", department: "Engineering", level: 2, salary: 105_000, joined_on: "2020-03-09", rating: 8 },
    { name: "Jacob Miller", country: "US", department: "Marketing", level: 1, salary: 72_000, joined_on: "2021-10-04", rating: 5 },
    { name: "Olivia Brown", country: "US", department: "Sales", level: 2, salary: 80_000, joined_on: "2022-05-16", rating: 9 },
    { name: "Noah Wilson", country: "US", department: "Engineering", level: 2, salary: 100_000, joined_on: "2023-01-09", contractor: true },
    { name: "Oliver Smith", country: "GB", department: "Finance", level: 1, salary: 42_000, joined_on: "2020-11-02", rating: 7 },
    { name: "Amelia Jones", country: "GB", department: "Design", level: 2, salary: 50_000, joined_on: "2021-03-15", rating: 10 },
    { name: "Harry Taylor", country: "GB", department: "Engineering", level: 2, salary: 48_000, joined_on: "2019-07-01", rating: 8,
      last_working_day: "2027-04-15" },
    { name: "Lukas Müller", country: "DE", department: "Engineering", level: 2, salary: 58_000, joined_on: "2020-08-03", rating: 8 },
    { name: "Anna Schmidt", country: "DE", department: "People", level: 1, salary: 48_000, joined_on: "2022-09-12", rating: 9, promoted: true },
    { name: "Felix Wagner", country: "DE", department: "Sales", level: 1, salary: 49_000, joined_on: "2026-11-02", rating: 8 },
    { name: "Liam Tremblay", country: "CA", department: "Product", level: 2, salary: 72_000, joined_on: "2021-01-18", rating: 8 },
    { name: "Chloé Roy", country: "CA", department: "Operations", level: 1, salary: 50_000, joined_on: "2023-04-03", rating: 6 },
    { name: "Ethan Martin", country: "CA", department: "Engineering", level: 1, salary: 70_000, joined_on: "2022-03-07",
      last_working_day: "2026-06-30" },
    { name: "Wei Ling Tan", country: "SG", department: "Engineering", level: 2, salary: 78_000, joined_on: "2020-05-11", rating: 9,
      joining_rsu: 20_000 },
    { name: "Arjun Raj", country: "SG", department: "Marketing", level: 1, salary: 70_000, joined_on: "2024-02-05", contractor: true }
  ].map { |person| person.merge(joined_on: Date.iso8601(person[:joined_on]), last_working_day: person[:last_working_day] && Date.iso8601(person[:last_working_day])) }.freeze
end
