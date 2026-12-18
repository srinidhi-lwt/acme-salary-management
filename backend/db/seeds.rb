ReferenceData.load!

# A handful of employees so the app has something to show in development.
# Replaced by the 10,000-employee seed in a later step.
[
  [ "Ananya Rao", "Engineering", "Lead Engineer", "IN", "full_time", "2019-06-03" ],
  [ "James Carter", "Sales", "Account Manager", "US", "full_time", "2021-02-15" ],
  [ "Olivia Smith", "Design", "Senior Product Designer", "GB", "contractor", "2022-09-01" ],
  [ "Lukas Becker", "Product", "Product Manager", "DE", "full_time", "2020-11-09" ],
  [ "Emily Tremblay", "Finance", "Accountant", "CA", "full_time", "2023-01-16" ],
  [ "Wei Ling Tan", "Operations", "Operations Manager", "SG", "full_time", "2018-07-23" ]
].each do |name, department, title, country, type, joined|
  Employee.find_or_create_by!(email: "#{name.parameterize(separator: '.')}@acme.example") do |e|
    e.assign_attributes(full_name: name, department:, job_title: title, country: Country.find_by!(code: country),
                        employment_type: type, joined_on: joined)
  end
end
