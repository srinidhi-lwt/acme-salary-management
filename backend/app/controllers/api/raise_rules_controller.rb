module Api
  # GET /api/review_cycles/:review_cycle_id/raise_rules: a cycle's rule set
  # and its history. Gives the rule set in force (the latest batch's lines:
  # the default and the exceptions), every batch applied (newest first),
  # the previous cycle's rule set to start a new cycle from, the lists the
  # page picks from, and how many people were rated in each country,
  # department and rating.
  class RaiseRulesController < ApplicationController
    def index
      cycle = ReviewCycle.find_by(id: params[:review_cycle_id])
      return render json: { error: "No review cycle with id #{params[:review_cycle_id]}" }, status: :not_found unless cycle

      batches = cycle.raise_rule_batches.newest_first.includes(:created_by, :lines).to_a

      render json: {
        review_cycle: ReviewCycleSerializer.new(cycle).as_json,
        rating_levels: RatingLevel.by_score.map { |level| rating_level_json(level) },
        countries: Country.order(:name).map { |c| { id: c.id, name: c.name, code: c.code, currency: c.currency } },
        departments: Department.order(:name).map { |d| { id: d.id, name: d.name } },
        rule_set: batches.first && in_force_json(batches),
        batches: batches.map { |batch| batch_json(batch) },
        previous: previous_rule_set(cycle),
        rated: rated_people(cycle)
      }
    end

    private

    def rating_level_json(level)
      { id: level.id, score: level.score, out_of: level.out_of, label: level.label,
        promotion_allowed: level.promotion_allowed? }
    end

    def rule_set_json(batch)
      defaults, exceptions = batch.lines.partition(&:default?)
      {
        batch_id: batch.id,
        default: defaults.map do |line|
          { rating_level_id: line.rating_level_ids.first, raise_percent: line.raise_percent.to_f,
            promotion_extra_percent: line.promotion_extra_percent&.to_f }
        end,
        exceptions: exceptions.map { |line| exception_json(line) }
      }
    end

    def exception_json(line)
      { rating_level_ids: line.rating_level_ids, country_ids: line.country_ids, department_ids: line.department_ids,
        raise_percent: line.raise_percent.to_f, promotion_extra_percent: line.promotion_extra_percent&.to_f }
    end

    def batch_json(batch)
      rule_set_json(batch).merge(id: batch.id, created_by: batch.created_by.name, created_at: batch.created_at.iso8601)
    end

    # The rule set in force, saying who added each rule override, and who
    # set the default as it is: the earliest Apply from which that line
    # has stayed the same in every Apply since.
    def in_force_json(batches)
      json = rule_set_json(batches.first)
      json[:default_added] = added(batches) { |batch| batch.lines.select(&:default?).map { |l| signature(l) } }
      json[:exceptions].zip(batches.first.lines.reject(&:default?)).each do |entry, line|
        mine = signature(line)
        entry[:added] = added(batches) { |batch| batch.lines.reject(&:default?).map { |l| signature(l) }.include?(mine) && mine }
      end
      json
    end

    # batches newest first; the block gives what must stay the same.
    def added(batches)
      now = yield(batches.first)
      since = batches.take_while { |batch| yield(batch) == now }.last
      { by: since.created_by.name, at: since.created_at.iso8601 }
    end

    def signature(line)
      [ line.rating_level_ids, line.country_ids.sort, line.department_ids.sort, line.raise_percent.to_d,
        line.promotion_extra_percent&.to_d ]
    end

    # The rule set in force for the cycle before this one, if any.
    def previous_rule_set(cycle)
      earlier = ReviewCycle.where(starts_on: ...cycle.starts_on).newest_first.first
      batch = earlier&.raise_rule_batches&.newest_first&.first
      batch && rule_set_json(batch).merge(review_cycle: earlier.name)
    end

    # People rated in this cycle, by country, department (from their job
    # title today) and rating.
    def rated_people(cycle)
      PerformanceReview.where(review_cycle: cycle)
        .joins(employee: { current_salary: :job_title })
        .group("employees.country_id", "job_titles.department_id", "performance_reviews.rating_level_id")
        .count
        .map { |(country_id, department_id, rating_level_id), people| { country_id:, department_id:, rating_level_id:, people: } }
    end
  end
end
