# A person's rating and promotion in one review cycle, as sent by the
# Performance management system. Read only here: rows are only ever added.
class PerformanceReview < ApplicationRecord
  include AppendOnly

  belongs_to :review_cycle
  belongs_to :employee
  belongs_to :rating_level

  validates :rated_on, presence: true
  validates :employee_id, uniqueness: { scope: :review_cycle_id, message: "already has a review in this cycle" }
  validate :promotion_needs_a_high_enough_rating

  private

  def promotion_needs_a_high_enough_rating
    return unless promoted && rating_level && !rating_level.promotion_allowed?

    errors.add(:promoted, "needs a rating of #{RatingLevel::PROMOTION_FROM_SCORE} or more")
  end
end
