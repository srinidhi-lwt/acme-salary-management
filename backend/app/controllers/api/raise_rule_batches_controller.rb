module Api
  # POST /api/review_cycles/:review_cycle_id/raise_rule_batches: applies a
  # rule set to a draft cycle. Body:
  #   default:    [{ rating_level_id, raise_percent, promotion_extra_percent, bonus_percent, rsu_amounts }]  one per rating
  #   exceptions: [{ rating_level_ids, country_ids, department_ids, raise_percent, promotion_extra_percent,
  #                  bonus_percent, rsu_amounts }]
  #   rsu_amounts: { country_id => amount in that country's currency }
  # Adds one batch, its lines, and a rule row for each country, department
  # and rating whose raise changes. Nothing else happens: no pay changes.
  class RaiseRuleBatchesController < ApplicationController
    def create
      cycle = ReviewCycle.find_by(id: params[:review_cycle_id])
      return render json: { error: "No review cycle with id #{params[:review_cycle_id]}" }, status: :not_found unless cycle

      set = RaiseRuleSet.new(review_cycle: cycle, user: current_user, default: default_params, exceptions: exception_params)
      if set.save
        render json: { batch_id: set.result.batch.id, rules_changed: set.result.rules_changed }, status: :created
      else
        render json: { errors: set.full_messages, field_errors: set.errors }, status: :unprocessable_content
      end
    end

    private

    def default_params
      Array(params[:default]).map do |row|
        row.permit(:rating_level_id, *RaiseRuleLine::PERCENTS, rsu_amounts: {}).to_h.symbolize_keys
      end
    end

    def exception_params
      Array(params[:exceptions]).map do |row|
        row.permit(*RaiseRuleLine::PERCENTS, rsu_amounts: {}, rating_level_ids: [], country_ids: [], department_ids: [])
           .to_h.symbolize_keys
      end
    end
  end
end
