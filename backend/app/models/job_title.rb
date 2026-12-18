class JobTitle < ApplicationRecord
  belongs_to :department

  # A title always means one job, so it is unique across departments.
  validates :title, presence: true, uniqueness: true
  validates :level, numericality: { only_integer: true, greater_than: 0 },
                    uniqueness: { scope: :department_id }

  def senior_to?(other) = department_id == other.department_id ? level > other.level : false
end
