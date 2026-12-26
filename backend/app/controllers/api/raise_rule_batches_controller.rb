module Api
  # POST /api/review_cycles/:review_cycle_id/raise_rule_batches: applies a
  # rule set to a draft cycle. Body:
  #   default:    [{ rating_level_id, raise_percent, promotion_extra_percent }]  one per rating
  #   countries:  [{ country_id, rating_level_id, raise_percent, promotion_extra_percent }]  only what a country changes
  #   exceptions: [{ rating_level_ids, country_ids, department_ids, raise_percent, promotion_extra_percent,
  #                  rsu_amount, variable_pay_amount }]  a part left out = keep
  # Adds one batch, its lines, and a rule row for each country, department
  # and rating whose raise changes. Nothing else happens: no pay changes.
  class RaiseRuleBatchesController < ApplicationController
    def create
      cycle = ReviewCycle.find_by(id: params[:review_cycle_id])
      return render json: { error: "No appraisal cycle with id #{params[:review_cycle_id]}" }, status: :not_found unless cycle

      set = RaiseRuleSet.new(review_cycle: cycle, user: current_user, default: default_params,
                             countries: country_params, exceptions: exception_params)
      if set.save
        render json: { batch_id: set.result.batch.id, rules_changed: set.result.rules_changed }, status: :created
      else
        render json: { errors: set.full_messages, field_errors: set.errors }, status: :unprocessable_content
      end
    end

    private

    # The rows sent under a key; anything that isn't a row is left out.
    def rows(key) = Array(params[key]).grep(ActionController::Parameters)

    def default_params
      rows(:default).map do |row|
        row.permit(:rating_level_id, *RaiseRuleLine::PERCENTS).to_h.symbolize_keys
      end
    end

    def country_params
      rows(:countries).map do |row|
        row.permit(:country_id, :rating_level_id, *RaiseRuleLine::PERCENTS).to_h.symbolize_keys
      end
    end

    def exception_params
      rows(:exceptions).map do |row|
        row.permit(*RaiseRuleLine::VALUES, rating_level_ids: [], country_ids: [], department_ids: [])
           .to_h.symbolize_keys
      end
    end
  end
end
