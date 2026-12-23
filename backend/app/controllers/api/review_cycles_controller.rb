module Api
  # GET /api/review_cycles: every cycle, newest first, with how many people
  # were rated in it and how many rules are in force.
  class ReviewCyclesController < ApplicationController
    def index
      reviews = PerformanceReview.group(:review_cycle_id).count
      rules = RaiseRule.current.group(:review_cycle_id).count

      render json: {
        review_cycles: ReviewCycle.newest_first.map do |cycle|
          ReviewCycleSerializer.new(cycle).as_json.merge(reviews: reviews.fetch(cycle.id, 0), rules: rules.fetch(cycle.id, 0))
        end
      }
    end
  end
end
