FactoryBot.define do
  factory :employee do
    sequence(:full_name) { |n| "Employee #{n}" }
    sequence(:email) { |n| "employee#{n}@acme.example" }
    department { "Engineering" }
    job_title { "Software Engineer" }
    country_code { "IN" }
    employment_type { "full_time" }
    joined_on { Date.new(2022, 4, 1) }

    trait :exited do
      exited_on { Date.new(2024, 3, 31) }
    end
  end
end
