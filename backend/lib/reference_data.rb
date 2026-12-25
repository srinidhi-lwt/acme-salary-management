# The lists HR picks from (countries, departments, job titles and the
# rating scale) and the HR team who record pay changes. load! is safe to run again and again:
# rows are updated, not duplicated.
module ReferenceData
  COUNTRIES = [
    # code, name, currency
    [ "IN", "India", "INR" ],
    [ "US", "United States", "USD" ],
    [ "GB", "United Kingdom", "GBP" ],
    [ "DE", "Germany", "EUR" ],
    [ "CA", "Canada", "CAD" ],
    [ "SG", "Singapore", "SGD" ]
  ].freeze

  # Job titles per department, from most junior to most senior.
  # The order is the promotion path; position 1 is level 1.
  JOB_TITLES = {
    "Engineering" => [ "Software Engineer", "Senior Software Engineer", "Lead Engineer", "Engineering Manager", "Engineering Director" ],
    "Product" => [ "Associate Product Manager", "Product Manager", "Senior Product Manager", "Group Product Manager" ],
    "Design" => [ "Product Designer", "Senior Product Designer", "Design Lead", "Principal Designer" ],
    "Sales" => [ "Sales Executive", "Account Manager", "Sales Manager", "Sales Head" ],
    "Marketing" => [ "Marketing Executive", "Marketing Manager", "Marketing Head" ],
    "Operations" => [ "Operations Associate", "Operations Manager", "Operations Head" ],
    "People" => [ "HR Associate", "HR Manager", "HR Head" ],
    "Finance" => [ "Accountant", "Finance Manager", "Finance Head" ]
  }.freeze

  # The rating scale, out of 10, as Performance management sends it.
  RATING_LEVELS = [
    [ 5, "Did not meet expectations" ],
    [ 6, "Below expectations" ],
    [ 7, "Met some expectations" ],
    [ 8, "Met all expectations" ],
    [ 9, "Beyond expectations" ],
    [ 10, "Needle mover" ]
  ].freeze
  RATING_OUT_OF = 10

  # Who records pay changes. The first is the one the app acts as until
  # sign-in exists.
  USERS = [
    # name, email, role
    [ "Meera Iyer", "meera.iyer@acme.example", "HR Manager" ],
    [ "Daniel Brooks", "daniel.brooks@acme.example", "HR Executive" ],
    [ "Sara Lim", "sara.lim@acme.example", "Payroll Officer" ]
  ].freeze

  module_function

  # countries: codes, departments: names, to load only some (the play set).
  def load!(countries: nil, departments: nil)
    ActiveRecord::Base.transaction do
      COUNTRIES.each do |code, name, currency|
        next if countries && !countries.include?(code)

        Country.find_or_initialize_by(code:).update!(name:, currency:)
      end

      JOB_TITLES.each do |department_name, titles|
        next if departments && !departments.include?(department_name)

        department = Department.find_or_create_by!(name: department_name)
        titles.each.with_index(1) do |title, level|
          JobTitle.find_or_initialize_by(title:).update!(department:, level:)
        end
      end

      RATING_LEVELS.each do |score, label|
        RatingLevel.find_or_initialize_by(score:).update!(label:, out_of: RATING_OUT_OF)
      end

      USERS.each do |name, email, role|
        User.find_or_initialize_by(email:).update!(name:, role:)
      end
    end
  end
end
