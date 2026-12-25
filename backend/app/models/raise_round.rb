# Who a review cycle's appraisal applies to: full-time staff (contractors
# aren't reviewed) rated in the cycle and, in a draft cycle, full-time staff
# working on the raise date whose manager gave no rating: they count as
# rated DEFAULT_SCORE, not promoted. Everyone is in the cycle except:
#   - on_notice: leaving by NOTICE_DAYS after the raise date;
#   - too_new: joined less than SETTLED_MONTHS before the raise date.
# A published cycle stays as it was published: rated people only.
# Worked out from the ratings and the people's dates; nothing is stored.
class RaiseRound
  NOTICE_DAYS = 60
  SETTLED_MONTHS = 6
  DEFAULT_SCORE = 6

  SCORE_SQL = "COALESCE(rating_levels.score, #{DEFAULT_SCORE})".freeze
  RATING_SQL = "COALESCE(performance_reviews.rating_level_id, " \
               "(SELECT r6.id FROM rating_levels r6 WHERE r6.score = #{DEFAULT_SCORE}))".freeze

  # Each person's place in the cycle, for a query on people(cycle).
  def self.bucket_sql(cycle)
    quote = ->(date) { ActiveRecord::Base.connection.quote(date.iso8601) }
    leaving_before = quote.(cycle.raise_effective_on + NOTICE_DAYS)
    joined_after = quote.(cycle.raise_effective_on.months_ago(SETTLED_MONTHS))
    <<~SQL.squish
      CASE
        WHEN employees.last_working_day IS NOT NULL
          AND employees.last_working_day < #{leaving_before} THEN 'on_notice'
        WHEN employees.joined_on > #{joined_after} THEN 'too_new'
        ELSE 'in_round'
      END
    SQL
  end

  # Everyone the cycle looks at, with their review (if any) and its rating
  # level joined in.
  def self.people(cycle)
    reviews = ActiveRecord::Base.sanitize_sql_array(
      [ "LEFT JOIN performance_reviews ON performance_reviews.employee_id = employees.id " \
        "AND performance_reviews.review_cycle_id = ?", cycle.id ]
    )
    scope = Employee.where(employment_type: "full_time").joins(reviews)
                    .joins("LEFT JOIN rating_levels ON rating_levels.id = performance_reviews.rating_level_id")
    return scope.where.not(performance_reviews: { id: nil }) unless cycle.draft?

    scope.where("performance_reviews.id IS NOT NULL OR (employees.joined_on <= :day AND " \
                "(employees.last_working_day IS NULL OR employees.last_working_day >= :day))",
                day: cycle.raise_effective_on)
  end

  def self.in_round(cycle) = people(cycle).where("#{bucket_sql(cycle)} = 'in_round'")

  def initialize(cycle)
    @cycle = cycle
  end

  def summary
    rows = self.class.people(@cycle).joins(current_salary: :job_title)
                     .pluck(Arel.sql(self.class.bucket_sql(@cycle)), "employees.country_id", "job_titles.department_id",
                            Arel.sql(SCORE_SQL), "performance_reviews.promoted", "performance_reviews.id")
                     .map { |bucket, country, department, score, promoted, review| { bucket:, country:, department:, score:, promoted:, rated: !review.nil? } }
    in_round = rows.select { |r| r[:bucket] == "in_round" }
    {
      rated: rows.count { |r| r[:rated] },
      in_round: in_round.size,
      not_rated: in_round.count { |r| !r[:rated] },
      default_score: DEFAULT_SCORE,
      promoted: in_round.count { |r| r[:promoted] },
      left_out: { on_notice: rows.count { |r| r[:bucket] == "on_notice" }, too_new: rows.count { |r| r[:bucket] == "too_new" } },
      contractors: working_contractors,
      joined_before: @cycle.raise_effective_on << SETTLED_MONTHS,
      notice_days: NOTICE_DAYS,
      by_country: in_round.group_by { |r| r[:country] }.map do |country_id, people|
        { country_id:, people: people.size, by_score: people.map { |r| r[:score] }.tally }
      end,
      by_department: in_round.group_by { |r| r[:department] }.map do |department_id, people|
        { department_id:, people: people.size, by_score: people.map { |r| r[:score] }.tally }
      end
    }
  end

  private

  # Contractors working on the raise date: not reviewed, so not in a cycle.
  def working_contractors
    raise_on = @cycle.raise_effective_on
    Employee.where(employment_type: "contractor").where(joined_on: ..raise_on)
            .where("last_working_day IS NULL OR last_working_day >= ?", raise_on).count
  end
end
