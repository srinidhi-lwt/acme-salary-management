module Api
  # GET /api/review_cycles: every cycle, newest first, with how many people
  # were rated, how many are in its raise round, and its rule sets.
  # GET /api/review_cycles/:id: one round in detail: who is in it, who is
  # left out and why, by country, rating and department.
  class ReviewCyclesController < ApplicationController
    def index
      reviews = PerformanceReview.group(:review_cycle_id).count
      in_round = RaiseRound.in_round_by_cycle
      batches = RaiseRuleBatch.group(:review_cycle_id).count

      render json: {
        review_cycles: ReviewCycle.newest_first.map do |cycle|
          ReviewCycleSerializer.new(cycle).as_json.merge(
            reviews: reviews.fetch(cycle.id, 0), in_round: in_round.fetch(cycle.id, 0), batches: batches.fetch(cycle.id, 0)
          )
        end
      }
    end

    def show
      cycle = ReviewCycle.find_by(id: params[:id])
      return render json: { error: "No review cycle with id #{params[:id]}" }, status: :not_found unless cycle

      latest = cycle.raise_rule_batches.newest_first.includes(:created_by).first
      render json: {
        review_cycle: ReviewCycleSerializer.new(cycle).as_json,
        round: RaiseRound.new(cycle).summary,
        rules: latest && { applied_by: latest.created_by.name, applied_at: latest.created_at.iso8601 },
        rating_levels: RatingLevel.by_score.map { |l| { id: l.id, score: l.score, label: l.label } },
        countries: Country.order(:name).map { |c| { id: c.id, name: c.name } },
        departments: Department.order(:name).map { |d| { id: d.id, name: d.name } }
      }
    end
  end
end
