# The raise for everyone in one country and department with one rating, in
# one review cycle: raise_percent, plus promotion_extra_percent for those
# promoted (ratings 8 to 10 only). Added by HR from the Raise rules page.
#
# Rows are only ever added. Applying a rule for the same cycle, country,
# department and rating adds a new row, which replaces the earlier one;
# the earlier row stays as history. A raised cycle's rules never change.
class RaiseRule < ApplicationRecord
  include AppendOnly

  COMBINATION = %i[review_cycle_id country_id department_id rating_level_id].freeze

  belongs_to :review_cycle
  belongs_to :country
  belongs_to :department
  belongs_to :rating_level
  belongs_to :created_by, class_name: "User"

  validates :raise_percent, presence: true, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 100 }
  validates :promotion_extra_percent, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 100 },
                                      allow_nil: true
  validate :whole_hundredths
  validate :promotion_matches_the_rating
  validate :cycle_is_still_draft, on: :create

  # The rule in force for each combination: its latest row.
  scope :current, lambda {
    where.not(
      RaiseRule.from("raise_rules later").where(
        COMBINATION.map { |c| "later.#{c} = raise_rules.#{c}" }.join(" AND ") + " AND later.id > raise_rules.id"
      ).select("1").arel.exists
    )
  }

  # The rule this one replaces, if any: the latest earlier row for the same
  # cycle, country, department and rating.
  def replaced_rule
    RaiseRule.where(slice(*COMBINATION)).where(id: ...(id || Float::INFINITY)).order(:id).last
  end

  private

  # Checked on the value as typed: the column itself would round 12.345.
  def whole_hundredths
    %i[raise_percent promotion_extra_percent].each do |field|
      typed = BigDecimal(read_attribute_before_type_cast(field).to_s, exception: false)
      errors.add(field, "can have at most 2 decimals") if typed && (typed * 100) % 1 != 0
    end
  end

  def promotion_matches_the_rating
    return unless rating_level

    if rating_level.promotion_allowed?
      errors.add(:promotion_extra_percent, "is needed for rating #{rating_level.score}") if promotion_extra_percent.nil?
    elsif !promotion_extra_percent.nil?
      errors.add(:promotion_extra_percent, "isn't allowed for rating #{rating_level.score}: " \
                                           "a promotion needs #{RatingLevel::PROMOTION_FROM_SCORE} or more")
    end
  end

  def cycle_is_still_draft
    return if review_cycle.nil? || review_cycle.draft?

    errors.add(:base, "#{review_cycle.name} is already raised: its rules can't change")
  end
end
