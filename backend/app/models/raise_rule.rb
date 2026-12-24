# The raise for everyone in one country and department with one rating, in
# one review cycle: raise_percent, plus promotion_extra_percent for those
# promoted (ratings 8 to 10 only), RSUs as a percent of the yearly salary
# before the raise (0 = none) and variable pay, a fixed amount in the
# country's money (0 = none). Written when HR applies a rule set: one
# row for each country, department and rating whose raise it changed,
# pointing at its batch and the line that set it.
#
# Rows are only ever added: the latest row for a cycle, country, department
# and rating is the rule in force; earlier rows stay as history.
class RaiseRule < ApplicationRecord
  include AppendOnly

  COMBINATION = %i[review_cycle_id country_id department_id rating_level_id].freeze

  belongs_to :review_cycle
  belongs_to :country
  belongs_to :department
  belongs_to :rating_level
  belongs_to :raise_rule_batch
  belongs_to :raise_rule_line

  validates :raise_percent, presence: true, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 100 }
  validates :promotion_extra_percent, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 100 },
                                      allow_nil: true
  validates :rsu_percent, presence: true, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 100 }
  validates :variable_pay_amount, presence: true, numericality: { greater_than_or_equal_to: 0 }

  # The rule in force for each combination: its latest row.
  scope :current, lambda {
    where.not(
      RaiseRule.from("raise_rules later").where(
        COMBINATION.map { |c| "later.#{c} = raise_rules.#{c}" }.join(" AND ") + " AND later.id > raise_rules.id"
      ).select("1").arel.exists
    )
  }
end
