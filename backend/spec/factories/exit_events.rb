FactoryBot.define do
  factory :exit_event do
    employee
    kind { "recorded" }
    last_working_day { Date.new(2027, 2, 16) }
    recorded_by { association :user }
    recorded_on { Date.new(2026, 12, 18) }

    trait :cancelled do
      kind { "cancelled" }
      last_working_day { nil }
      cancels { association :exit_event, employee: }
    end
  end
end
