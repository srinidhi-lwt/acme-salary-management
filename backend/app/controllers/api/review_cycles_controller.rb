module Api
  # GET /api/review_cycles: every cycle, newest first, with how many people
  # were rated, how many are in its raise round, and its rule sets.
  # GET /api/review_cycles/:id: one round in detail: who is in it, who is
  # left out and why, by country, rating and department.
  # GET /api/review_cycles/:id/publication: what publishing the round would
  # add, or why it can't yet. POST /api/review_cycles/:id/publish adds it.
  # POST /api/review_cycles { start_year }: a new draft cycle, with its
  # ratings from Performance management's file.
  class ReviewCyclesController < ApplicationController
    def index
      reviews = PerformanceReview.group(:review_cycle_id).count
      batches = RaiseRuleBatch.group(:review_cycle_id).count

      render json: {
        years_to_create: ReviewCycle.years_to_create,
        review_cycles: ReviewCycle.newest_first.map do |cycle|
          ReviewCycleSerializer.new(cycle).as_json.merge(
            reviews: reviews.fetch(cycle.id, 0), in_round: RaiseRound.in_round(cycle).count, batches: batches.fetch(cycle.id, 0)
          )
        end
      }
    end

    def create
      start_year = Integer(params.require(:start_year), exception: false)
      unless ReviewCycle.years_to_create.include?(start_year)
        return render json: { errors: [ "Pick a year from FY #{ReviewCycle::FIRST_YEAR}–#{(ReviewCycle::FIRST_YEAR + 1) % 100} to next year, one without a cycle" ] }, status: :unprocessable_content
      end

      cycle = ReviewCycle.for_year(start_year, created_by: current_user)
      ratings = nil
      ReviewCycle.transaction do
        cycle.save!
        ratings = PerformanceRatingsFile.new.load_into!(cycle)
      end
      render json: { review_cycle: ReviewCycleSerializer.new(cycle).as_json, ratings: }, status: :created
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

    # GET /api/review_cycles/:id/publication?country_id=&department_id=
    # What publishing would add. A country and a department (of the
    # person's title) narrow everything shown: figures, totals and lines.
    # Publishing itself is always the whole round (all_people).
    # A draft: what publishing would add, worked out from its rules. A
    # published cycle: what it added, read from the pay lines it saved.
    def publication
      cycle = find_cycle or return
      source = cycle.draft? ? RoundPublication.new(cycle:, user: current_user) : PublishedRound.new(cycle)
      render json: publication_json(source)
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
      render json: { error: "No appraisal cycle with id #{params[:id]}" }, status: :not_found unless cycle
      cycle
    end

    def publication_json(publication)
      lines = publication.lines
      picked = lambda do |employee, department|
        (params[:country_id].blank? || employee.country_id == params[:country_id].to_i) &&
          (params[:department_id].blank? || department.id == params[:department_id].to_i)
      end
      shown = lines.select { |l| picked[l.employee, l.job_title.department] }
      money = ->(amount) { SalaryHistory.money(amount) }
      count = ->(key) { lines.group_by(&key).map { |thing, group| { id: thing.id, name: thing.name, people: group.size } }.sort_by { |x| x[:name] } }
      {
        published: publication.is_a?(PublishedRound) ? { by: publication.published_by, at: publication.published_at } : nil,
        problems: publication.problems,
        all_people: lines.size,
        people: shown.size,
        promotions: shown.count(&:promoted?),
        not_rated: shown.count { |l| !l.rated },
        unchanged: publication.unchanged_people.count { |employee, department| picked[employee, department] },
        by_currency: shown.group_by { |l| l.base.currency }.sort.map do |currency, group|
          { currency:, people: group.size, salary_before: money[group.sum { |l| l.base.annual_salary }],
            salary_after: money[group.sum(&:salary)],
            variable_pay: money[group.sum { |l| l.variable_pay.to_d }], rsu: money[group.sum { |l| l.rsu.to_d }] }
        end,
        # Who is in the round by country and by department, to filter by.
        countries: count[->(l) { l.employee.country }],
        departments: count[->(l) { l.job_title.department }],
        # The first PREVIEW_LINES of the lines shown.
        lines: shown.first(PREVIEW_LINES).map do |l|
          { employee_id: l.employee.id, full_name: l.employee.full_name, country: l.employee.country.name,
            department: l.job_title.department.name,
            score: l.rating_level.score, rated: l.rated, promoted: l.promoted?, half: l.share != 1, percent: l.percent.to_f,
            job_title: l.job_title.title, currency: l.base.currency, salary_before: money[l.base.annual_salary],
            salary_after: money[l.salary], variable_pay: money[l.variable_pay], rsu: money[l.rsu] }
        end
      }
    end
  end
end
