FactoryBot.define do
  factory :employee do
    sequence(:full_name) { |n| "Employee #{n}" }
    sequence(:email) { |n| "employee#{n}@acme.example" }
    country
    employment_type { "full_time" }
    joined_on { Date.new(2022, 4, 1) }
    # exited_on: a last working day, saved as a recorded exit event.
    transient do
      exited_on { nil }
    end

    after(:create) do |employee, ctx|
      if ctx.exited_on
        create(:exit_event, employee:, last_working_day: ctx.exited_on,
                            recorded_on: [ ctx.exited_on - 30, employee.joined_on ].max)
      end
    end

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
