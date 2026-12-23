# One Apply on the Appraisal rules page: the whole rule set for a review cycle
# as it stood then (its lines), and the rules it changed. Batches are only
# ever added; the latest batch's lines are the rule set in force.
class RaiseRuleBatch < ApplicationRecord
  include AppendOnly

  belongs_to :review_cycle
  belongs_to :created_by, class_name: "User"
  has_many :lines, -> { order(:position) }, class_name: "RaiseRuleLine", dependent: :restrict_with_exception,
                                            inverse_of: :raise_rule_batch
  has_many :raise_rules, dependent: :restrict_with_exception

  scope :newest_first, -> { order(id: :desc) }
end
