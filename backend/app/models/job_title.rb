class JobTitle < ApplicationRecord
  belongs_to :department

  # A title always means one job, so it is unique across departments.
  validates :title, presence: true, uniqueness: true
  validates :level, numericality: { only_integer: true, greater_than: 0 },
                    uniqueness: { scope: :department_id }

  # A move counts as a step up when the level is higher, even into another
  # department (agreed rule; sideways moves are not supported yet).
  def senior_to?(other) = level > other.level
end
