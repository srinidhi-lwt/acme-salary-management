FactoryBot.define do
  factory :country do
    code { "IN" }
    name { "India" }
    currency { "INR" }
    initialize_with { Country.find_or_initialize_by(code:) }
  end

  factory :department do
    name { "Engineering" }
    initialize_with { Department.find_or_initialize_by(name:) }
  end

  factory :job_title do
    department
    title { "Software Engineer" }
    level { 1 }
    initialize_with { JobTitle.find_or_initialize_by(title:) }
  end
end

FactoryBot.define do
  factory :rating_level do
    score { 9 }
    out_of { 10 }
    label { "Beyond expectations" }
    initialize_with { RatingLevel.find_or_initialize_by(score:) }
  end

  factory :review_cycle do
    name { "FY 2026–27" }
    starts_on { Date.new(2026, 4, 1) }
    ends_on { Date.new(2027, 3, 31) }
    raise_effective_on { Date.new(2027, 4, 1) }
    status { "draft" }
    created_by { association :user }
    initialize_with { ReviewCycle.find_or_initialize_by(name:) }

    trait :raised do
      name { "FY 2025–26" }
      starts_on { Date.new(2025, 4, 1) }
      ends_on { Date.new(2026, 3, 31) }
      raise_effective_on { Date.new(2026, 4, 1) }
      status { "raised" }
    end
  end

  factory :performance_review do
    review_cycle
    employee
    rating_level
    promoted { false }
    rated_on { Date.new(2027, 3, 15) }
  end

  factory :raise_rule_batch do
    review_cycle
    created_by { association :user }
  end

  factory :raise_rule_line do
    raise_rule_batch
    sequence(:position)
    kind { "default" }
    rating_level_ids { [ create(:rating_level).id ] }
    country_ids { [] }
    department_ids { [] }
    raise_percent { 14 }
    promotion_extra_percent { 5 }
    rsu_percent { 0 }
  end

  factory :raise_rule do
    raise_rule_batch
    review_cycle { raise_rule_batch.review_cycle }
    raise_rule_line { association :raise_rule_line, raise_rule_batch: }
    country
    department
    rating_level
    raise_percent { 14 }
    promotion_extra_percent { 5 }
  end
end
