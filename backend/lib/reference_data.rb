# Loads the lists HR picks from (countries, departments, job titles).
# Safe to run again and again: existing rows are updated, not duplicated.
module ReferenceData
  module_function

  def load!
    ActiveRecord::Base.transaction do
      Catalog::COUNTRIES.each_value do |c|
        Country.find_or_initialize_by(code: c.code).update!(name: c.name, currency: c.currency)
      end

      Catalog::JOB_TITLES.each do |department_name, titles|
        department = Department.find_or_create_by!(name: department_name)
        titles.each.with_index(1) do |title, level|
          JobTitle.find_or_initialize_by(title:).update!(department:, level:)
        end
      end
    end
  end
end
