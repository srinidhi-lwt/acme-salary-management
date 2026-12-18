class Country < ApplicationRecord
  normalizes :code, :currency, with: ->(value) { value.strip.upcase }

  validates :code, presence: true, uniqueness: true, length: { is: 2 }
  validates :name, presence: true, uniqueness: true
  validates :currency, presence: true, length: { is: 3 }
end
