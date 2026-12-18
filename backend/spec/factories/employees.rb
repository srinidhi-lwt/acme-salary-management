FactoryBot.define do
  factory :employee do
    sequence(:full_name) { |n| "Employee #{n}" }
    sequence(:email) { |n| "employee#{n}@acme.example" }
    country
    employment_type { "full_time" }
    joined_on { Date.new(2022, 4, 1) }
    # An exit always comes with who recorded it and when.
    exit_recorded_by { association(:user) if exited_on }
    exit_recorded_on { exited_on }

    # Gives the employee a first salary line, as hiring does.
    trait :with_salary do
      transient do
        annual_salary { 1_200_000 }
        job_title { association(:job_title) }
      end

      after(:create) do |employee, ctx|
        create(:salary_history, employee:, job_title: ctx.job_title, annual_salary: ctx.annual_salary)
      end
    end

    trait :exited do
      exited_on { Date.new(2024, 3, 31) }
    end
  end
end
