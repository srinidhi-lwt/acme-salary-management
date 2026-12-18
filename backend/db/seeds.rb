# A handful of employees so the app has something to show in development.
# Replaced by the 10,000-employee seed in a later step.
ReferenceData.load!

[
  [ "Ananya Rao", "Lead Engineer", "IN", "full_time", "2019-06-03", 2_160_000 ],
  [ "James Carter", "Account Manager", "US", "full_time", "2021-02-15", 98_000 ],
  [ "Olivia Smith", "Senior Product Designer", "GB", "contractor", "2022-09-01", 72_000 ],
  [ "Lukas Becker", "Product Manager", "DE", "full_time", "2020-11-09", 84_000 ],
  [ "Emily Tremblay", "Accountant", "CA", "full_time", "2023-01-16", 68_000 ],
  [ "Wei Ling Tan", "Operations Manager", "SG", "full_time", "2018-07-23", 110_000 ]
].each do |name, title, country, type, joined, salary|
  employee = Employee.find_or_create_by!(email: "#{name.parameterize(separator: '.')}@acme.example") do |e|
    e.assign_attributes(full_name: name, country: Country.find_by!(code: country),
                        employment_type: type, joined_on: joined)
  end
  next if employee.current_salary

  SalaryChange.new(employee:, reason: "joining", job_title: JobTitle.find_by!(title:),
                   annual_salary: salary, added_on: employee.joined_on).save || raise("seed failed for #{name}")
end
