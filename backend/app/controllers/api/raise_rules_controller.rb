module Api
  # A review cycle's raise rules.
  #   GET  /api/review_cycles/:review_cycle_id/raise_rules: the rules in
  #        force, every row ever applied (newest first), the lists the form
  #        picks from, and how many people were rated in each country,
  #        department and rating.
  #   POST /api/review_cycles/:review_cycle_id/raise_rules: applies a rule,
  #        adding one row; it replaces any earlier rule for the same
  #        country, department and rating. Nothing else happens: no pay
  #        changes.
  class RaiseRulesController < ApplicationController
    before_action :find_cycle

    def index
      rows = @cycle.raise_rules.includes(:created_by).order(id: :desc).to_a
      current_ids = @cycle.raise_rules.current.pluck(:id).to_set

      render json: {
        review_cycle: ReviewCycleSerializer.new(@cycle).as_json,
        rating_levels: RatingLevel.by_score.map { |level| rating_level_json(level) },
        countries: Country.order(:name).map { |c| { id: c.id, name: c.name, code: c.code, currency: c.currency } },
        departments: Department.order(:name).map { |d| { id: d.id, name: d.name } },
        rules: rows.select { |rule| current_ids.include?(rule.id) }.map { |rule| rule_json(rule, current: true) },
        changes: rows.map { |rule| rule_json(rule, current: current_ids.include?(rule.id)) },
        rated: rated_people
      }
    end

    def create
      rule = RaiseRule.new(
        review_cycle: @cycle, created_by: current_user,
        country: Country.find_by(id: params[:country_id].to_s.presence),
        department: Department.find_by(id: params[:department_id].to_s.presence),
        rating_level: RatingLevel.find_by(id: params[:rating_level_id].to_s.presence),
        raise_percent: number(:raise_percent),
        promotion_extra_percent: number(:promotion_extra_percent)
      )

      if rule.save
        replaced = rule.replaced_rule
        render json: { rule: rule_json(rule, current: true), replaced: replaced && rule_json(replaced, current: false) },
               status: :created
      else
        render json: { errors: rule.errors.full_messages, field_errors: rule.errors.to_hash(true) },
               status: :unprocessable_content
      end
    end

    private

    def find_cycle
      @cycle = ReviewCycle.find_by(id: params[:review_cycle_id])
      render json: { error: "No review cycle with id #{params[:review_cycle_id]}" }, status: :not_found unless @cycle
    end

    # A number sent as a number or as text; anything else counts as missing.
    def number(key)
      value = params[key]
      value.is_a?(Numeric) || value.is_a?(String) ? value.to_s.strip.presence : nil
    end

    def rating_level_json(level)
      { id: level.id, score: level.score, out_of: level.out_of, label: level.label,
        promotion_allowed: level.promotion_allowed? }
    end

    def rule_json(rule, current:)
      {
        id: rule.id,
        country_id: rule.country_id,
        department_id: rule.department_id,
        rating_level_id: rule.rating_level_id,
        raise_percent: rule.raise_percent.to_f,
        promotion_extra_percent: rule.promotion_extra_percent&.to_f,
        created_by: rule.created_by.name,
        created_at: rule.created_at.iso8601,
        current:
      }
    end

    # People rated in this cycle, by country, department (from their job
    # title today) and rating.
    def rated_people
      PerformanceReview.where(review_cycle: @cycle)
        .joins(employee: { current_salary: :job_title })
        .group("employees.country_id", "job_titles.department_id", "performance_reviews.rating_level_id")
        .count
        .map { |(country_id, department_id, rating_level_id), people| { country_id:, department_id:, rating_level_id:, people: } }
    end
  end
end
