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
