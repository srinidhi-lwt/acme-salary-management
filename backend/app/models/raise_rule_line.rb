# One line of a rule set, as HR typed it. The default has one line per
# rating, for every country and department; an exception names some
# ratings, and some countries and departments (none named means every).
# Lines apply in position order, so a later line wins where they overlap.
# A line also sets the year-end bonus and RSU grant, as a percent of the
# yearly salary before the raise; 0 means none, and both need a raise.
class RaiseRuleLine < ApplicationRecord
  include AppendOnly

  KINDS = %w[default exception].freeze

  belongs_to :raise_rule_batch
  has_many :raise_rules, dependent: :restrict_with_exception

  serialize :rating_level_ids, coder: JSON
  serialize :country_ids, coder: JSON
  serialize :department_ids, coder: JSON

  validates :kind, inclusion: { in: KINDS }
  validates :position, numericality: { only_integer: true, greater_than: 0 }
  validates :raise_percent, presence: true
  validates :raise_percent, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 100 }, allow_nil: true
  validates :promotion_extra_percent, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 100 },
                                      allow_nil: true
  validates :bonus_percent, :rsu_percent, presence: true
  validates :bonus_percent, :rsu_percent, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 100 },
                                          allow_nil: true
  validate :whole_hundredths
  validate :bonus_and_rsu_need_a_raise
  validate :lists_name_real_rows
  validate :promotion_matches_the_ratings

  # Kept as JSON lists; [] means every country or department. (Without
  # type: Array, which would store an empty list as NULL.)
  %i[rating_level_ids country_ids department_ids].each do |field|
    define_method(field) { super() || [] }
  end

  def default? = kind == "default"

  def rating_levels = RatingLevel.where(id: rating_level_ids).by_score

  # Does this line set the raise for this country, department and rating?
  def covers?(country_id, department_id, rating_level_id)
    rating_level_ids.include?(rating_level_id) &&
      (country_ids.empty? || country_ids.include?(country_id)) &&
      (department_ids.empty? || department_ids.include?(department_id))
  end

  private

  # Checked on the value as typed: the column itself would round 12.345.
  def whole_hundredths
    %i[raise_percent promotion_extra_percent bonus_percent rsu_percent].each do |field|
      typed = BigDecimal(read_attribute_before_type_cast(field).to_s, exception: false)
      errors.add(field, "can have at most 2 decimals") if typed && (typed * 100) % 1 != 0
    end
  end

  def bonus_and_rsu_need_a_raise
    return unless raise_percent&.zero?

    errors.add(:bonus_percent, "needs a raise: no bonus without one") if bonus_percent&.positive?
    errors.add(:rsu_percent, "needs a raise: no RSU without one") if rsu_percent&.positive?
  end

  def lists_name_real_rows
    errors.add(:rating_level_ids, "needs at least one rating") if rating_level_ids.empty?
    { rating_level_ids: RatingLevel, country_ids: Country, department_ids: Department }.each do |field, model|
      ids = self[field]
      next errors.add(field, "must be a list of ids") unless ids.all?(Integer)
      errors.add(field, "names a row that doesn't exist") if model.where(id: ids).count != ids.uniq.size
    end
    if default? && (rating_level_ids.size != 1 || country_ids.any? || department_ids.any?)
      errors.add(:base, "A default line is one rating for every country and department")
    end
  end

  def promotion_matches_the_ratings
    return unless rating_level_ids.all?(Integer)

    scores = RatingLevel.where(id: rating_level_ids).pluck(:score)
    can_promote = scores.any? { |score| score >= RatingLevel::PROMOTION_FROM_SCORE }
    if can_promote && promotion_extra_percent.nil?
      errors.add(:promotion_extra_percent, "is needed for ratings #{RatingLevel::PROMOTION_FROM_SCORE} and above")
    elsif !can_promote && !promotion_extra_percent.nil?
      errors.add(:promotion_extra_percent, "isn't allowed: a promotion needs #{RatingLevel::PROMOTION_FROM_SCORE} or more")
    end
  end
end
