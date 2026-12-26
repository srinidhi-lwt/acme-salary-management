# One step on the rating scale, 6 to 10 out of 10 (seeded). A promotion
# can go with a rating of 8 or more; that is a rule of the app, not stored.
class RatingLevel < ApplicationRecord
  LOWEST_SCORE = 6
  PROMOTION_FROM_SCORE = 8

  has_many :performance_reviews, dependent: :restrict_with_error
  has_many :raise_rules, dependent: :restrict_with_error

  validates :score, numericality: { only_integer: true, greater_than_or_equal_to: LOWEST_SCORE }, uniqueness: true
  validates :out_of, numericality: { only_integer: true, greater_than_or_equal_to: :score }
  validates :label, presence: true

  scope :by_score, -> { order(:score) }

  def promotion_allowed? = score >= PROMOTION_FROM_SCORE
  def name = "#{score} · #{label}"
end
