# Who a review cycle's raise round applies to. Everyone rated in the cycle
# (full-time staff: contractors aren't reviewed) is in the round, except:
#   - on_notice: leaving by NOTICE_DAYS after the raise date;
#   - too_new: joined less than SETTLED_MONTHS before the raise date.
# Worked out from the ratings and the people's dates; nothing is stored.
class RaiseRound
  NOTICE_DAYS = 60
  SETTLED_MONTHS = 6

  # Each rated person's place in the round, for a query joining
  # performance_reviews, employees and review_cycles.
  BUCKET_SQL = <<~SQL.squish.freeze
    CASE
      WHEN employees.last_working_day IS NOT NULL
        AND employees.last_working_day < date(review_cycles.raise_effective_on, '+#{NOTICE_DAYS} days') THEN 'on_notice'
      WHEN employees.joined_on > date(review_cycles.raise_effective_on, '-#{SETTLED_MONTHS} months') THEN 'too_new'
      ELSE 'in_round'
    END
  SQL

  def self.reviews = PerformanceReview.joins(:employee, :review_cycle)

  # People in each cycle's round: { cycle_id => count }.
  def self.in_round_by_cycle
    reviews.where("#{BUCKET_SQL} = 'in_round'").group(:review_cycle_id).count
  end

  def initialize(cycle)
    @cycle = cycle
  end

  def summary
    rows = self.class.reviews.where(review_cycle: @cycle)
                     .joins(:rating_level, employee: { current_salary: :job_title })
                     .pluck(Arel.sql(BUCKET_SQL), "employees.country_id", "job_titles.department_id",
                            "rating_levels.score", "performance_reviews.promoted")
    in_round = rows.select { |bucket, *| bucket == "in_round" }
    {
      rated: rows.size,
      in_round: in_round.size,
      promoted: in_round.count { |*, promoted| promoted },
      left_out: { on_notice: rows.count { |b, *| b == "on_notice" }, too_new: rows.count { |b, *| b == "too_new" } },
      contractors: working_contractors,
      joined_before: @cycle.raise_effective_on << SETTLED_MONTHS,
      notice_days: NOTICE_DAYS,
      by_country: in_round.group_by { |_, country, *| country }.map do |country_id, people|
        { country_id:, people: people.size, by_score: people.map { |*, score, _| score }.tally }
      end,
      by_department: in_round.group_by { |_, _, department, *| department }.map do |department_id, people|
        { department_id:, people: people.size }
      end
    }
  end

  private

  # Contractors working on the raise date: not reviewed, so not in a round.
  def working_contractors
    raise_on = @cycle.raise_effective_on
    Employee.where(employment_type: "contractor").where(joined_on: ..raise_on)
            .where("last_working_day IS NULL OR last_working_day >= ?", raise_on).count
  end
end
