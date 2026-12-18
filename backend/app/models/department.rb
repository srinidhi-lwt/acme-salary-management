class Department < ApplicationRecord
  has_many :job_titles, -> { order(:level) }, dependent: :restrict_with_error, inverse_of: :department

  validates :name, presence: true, uniqueness: true
end
