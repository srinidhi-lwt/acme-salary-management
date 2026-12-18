FactoryBot.define do
  factory :user do
    name { "Meera Iyer" }
    email { "meera.iyer@acme.example" }
    role { "HR Manager" }
    initialize_with { User.find_or_initialize_by(email:) }
  end
end
