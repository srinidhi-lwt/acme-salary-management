# One yearly review and raise round, April to March (seeded). Ratings come
# in for the year; the raise applies from raise_effective_on. Draft until
# raised: only a draft cycle's raise rules can change. Each raised cycle in
# the sample data has the rule set that gave its raises.
class ReviewCycle < ApplicationRecord
  STATUSES = %w[draft raised].freeze

  belongs_to :created_by, class_name: "User"
  has_many :performance_reviews, dependent: :restrict_with_error
  has_many :raise_rule_batches, dependent: :restrict_with_error
  has_many :raise_rules, dependent: :restrict_with_error
  has_many :salary_histories, dependent: :restrict_with_error

  validates :name, presence: true, uniqueness: true
  validates :starts_on, :ends_on, :raise_effective_on, presence: true
  validates :status, inclusion: { in: STATUSES }

  scope :newest_first, -> { order(starts_on: :desc) }

  def draft? = status == "draft"
end
