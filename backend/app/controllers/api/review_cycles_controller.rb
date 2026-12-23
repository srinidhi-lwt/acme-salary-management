module Api
  # GET /api/review_cycles: every cycle, newest first, with how many people
  # were rated, how many are in its raise round, and its rule sets.
  # GET /api/review_cycles/:id: one round in detail: who is in it, who is
  # left out and why, by country, rating and department.
  # GET /api/review_cycles/:id/publication: what publishing the round would
  # add, or why it can't yet. POST /api/review_cycles/:id/publish adds it.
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
      cycle = find_cycle or return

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

    def publication
      cycle = find_cycle or return
      render json: publication_json(RoundPublication.new(cycle:, user: current_user))
    end

    def publish
      cycle = find_cycle or return
      publication = RoundPublication.new(cycle:, user: current_user)
      if publication.publish!
        render json: { published: publication.lines.size, review_cycle: ReviewCycleSerializer.new(cycle.reload).as_json },
               status: :created
      else
        render json: { errors: publication.problems }, status: :unprocessable_content
      end
    end

    private

    PREVIEW_LINES = 200

    def find_cycle
      cycle = ReviewCycle.find_by(id: params[:id])
      render json: { error: "No review cycle with id #{params[:id]}" }, status: :not_found unless cycle
      cycle
    end

    def publication_json(publication)
      lines = publication.lines
      money = ->(amount) { SalaryHistory.money(amount) }
      {
        problems: publication.problems,
        people: lines.size,
        promotions: lines.count(&:promoted?),
        unchanged: publication.unchanged,
        by_currency: lines.group_by { |l| l.base.currency }.sort.map do |currency, group|
          { currency:, people: group.size, salary_before: money[group.sum { |l| l.base.annual_salary }],
            salary_after: money[group.sum(&:salary)], bonus: money[group.sum { |l| l.bonus.to_d }],
            rsu: money[group.sum { |l| l.rsu.to_d }] }
        end,
        lines: lines.first(PREVIEW_LINES).map do |l|
          { employee_id: l.employee.id, full_name: l.employee.full_name, country: l.employee.country.name,
            score: l.review.rating_level.score, promoted: l.promoted?, half: l.share != 1, percent: l.percent.to_f,
            job_title: l.job_title.title, currency: l.base.currency, salary_before: money[l.base.annual_salary],
            salary_after: money[l.salary], bonus: money[l.bonus], rsu: money[l.rsu] }
        end
      }
    end
  end
end
