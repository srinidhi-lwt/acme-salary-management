FactoryBot.define do
  factory :salary_history do
    employee
    country { employee.country }
    job_title
    recorded_by { association :user }
    annual_salary { 1_200_000 }
    currency { country.currency }
    added_on { employee.joined_on }
    reason { "joining" }
  end
end
