# One yearly appraisal cycle, April to March, created by HR (or seeded).
# Ratings come in for the year from Performance management; the raise
# applies from raise_effective_on, 1 April after the year ends. Draft until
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

  # Whole months from a day to the raise date; 0 once it is under a month away.
  def months_until_raise(today = Date.current)
    (1..).take_while { |months| today.advance(months:) <= raise_effective_on }.size
  end

  # A draft cycle for the financial year starting in April of start_year:
  # FY 2026–27 rates 1 Apr 2026 – 31 Mar 2027 and raises from 1 Apr 2027.
  def self.for_year(start_year, created_by:)
    new(name: format("FY %<from>d–%<to>02d", from: start_year, to: (start_year + 1) % 100),
        starts_on: Date.new(start_year, 4, 1), ends_on: Date.new(start_year + 1, 3, 31),
        raise_effective_on: Date.new(start_year + 1, 4, 1), status: "draft", created_by:)
  end

  # The financial year running on a day: FY 2026–27 from 1 Apr 2026.
  def self.running_year(today = Date.current) = today.month >= 4 ? today.year : today.year - 1

  # The first financial year HR can create a cycle for: FY 2023–24.
  FIRST_YEAR = 2023

  # Years HR can create: from FY 2023–24 to next year, unless they exist
  # already, and none older than a published cycle (cycles are published
  # oldest first, so an older one could never be published).
  def self.years_to_create(today = Date.current)
    taken = pluck(:starts_on).map(&:year)
    after = where(status: "raised").maximum(:starts_on)&.year
    (FIRST_YEAR..running_year(today) + 1).to_a - taken - (after ? (FIRST_YEAR..after).to_a : [])
  end
end
