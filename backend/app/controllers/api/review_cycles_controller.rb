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
      render json: publication_json(source, cycle)
    end

    def publish
      cycle = find_cycle or return
      publication = RoundPublication.new(cycle:, user: current_user)
      if publication.publish!
        render json: { published: publication.lines.size, set_aside: publication.set_aside.size, review_cycle: ReviewCycleSerializer.new(cycle.reload).as_json },
               status: :created
      else
        render json: { errors: publication.problems }, status: :unprocessable_content
      end
    rescue ActiveRecord::ActiveRecordError => e
      # The save is one transaction, so a failure part way leaves nothing.
      Rails.logger.error("Publishing #{cycle&.name} failed: #{e.class}: #{e.message}")
      render json: { errors: [ "Publishing stopped part way, so nothing was saved and #{cycle&.name} is still a draft. Please try again." ] },
             status: :internal_server_error
    end

    private

    PAGE_SIZE = 50

    def find_cycle
      cycle = ReviewCycle.find_by(id: params[:id])
      render json: { error: "No appraisal cycle with id #{params[:id]}" }, status: :not_found unless cycle
      cycle
    end

    # The review page, one country and one department at a time: the biggest
    # country first, then its departments A to Z, unless the page names them.
    # Figures, totals and lines are for that pair; the whole cycle's counts
    # come too, and publishing always adds every line.
    def publication_json(publication, cycle)
      lines = publication.lines
      department_of = ->(line) { line.job_title.department }
      countries = tally(lines) { |l| l.employee.country }.sort_by { |c| [ -c[:people], c[:name] ] }
      country_id = picked_id(:country_id, countries)
      in_country = lines.select { |l| l.employee.country_id == country_id }
      departments = tally(in_country, &department_of).sort_by { |d| d[:name] }
      department_id = picked_id(:department_id, departments)
      shown = in_country.select { |l| department_of[l].id == department_id }.sort_by { |l| l.employee.full_name }
      rsus_held = rsus_held_before(shown.map { |l| l.employee.id }, cycle)
      page = text(:page).to_i.clamp(1, EmployeeSearch::MAX_PAGE)
      money = ->(amount) { SalaryHistory.money(amount) }
      {
        published: publication.is_a?(PublishedRound) ? { by: publication.published_by, at: publication.published_at } : nil,
        problems: publication.problems,
        # Whole months from today to the raise date: publishing now is this early.
        months_early: cycle.draft? ? cycle.months_until_raise : 0,
        set_aside: publication.set_aside.map { |s| { employee_id: s.employee.id, full_name: s.employee.full_name, reason: s.reason } },
        all_people: lines.size,
        all_promotions: lines.count(&:promoted?),
        country_id:, department_id:, countries:, departments:,
        people: shown.size,
        promotions: shown.count(&:promoted?),
        not_rated: shown.count { |l| !l.rated },
        unchanged: publication.unchanged_people.count { |employee, department| employee.country_id == country_id && department.id == department_id },
        by_currency: shown.group_by { |l| l.base.currency }.sort.map do |currency, group|
          { currency:, people: group.size, salary_before: money[group.sum { |l| l.base.annual_salary }],
            salary_after: money[group.sum(&:salary)],
            variable_pay: money[group.sum { |l| l.variable_pay.to_d }], rsu: money[group.sum { |l| l.rsu.to_d }],
            rsu_held: money[group.sum { |l| rsus_held[l.employee.id].to_d }] }
        end,
        page:, per_page: PAGE_SIZE,
        lines: shown.drop((page - 1) * PAGE_SIZE).first(PAGE_SIZE).map do |l|
          { employee_id: l.employee.id, full_name: l.employee.full_name, country: l.employee.country.name,
            department: department_of[l].name,
            score: l.rating_level.score, rated: l.rated, promoted: l.promoted?, half: l.share != 1, percent: l.percent.to_f,
            job_title: l.job_title.title, title_before: l.base.job_title.title, currency: l.base.currency,
            salary_before: money[l.base.annual_salary], salary_after: money[l.salary], variable_pay: money[l.variable_pay],
            rsu: money[l.rsu], rsu_held: money[rsus_held[l.employee.id]] }
        end
      }
    end

    # [{ id:, name:, people: }] for each thing the block gives, by line.
    def tally(lines, &thing)
      lines.group_by(&thing).map { |it, group| { id: it.id, name: it.name, people: group.size } }
    end

    # The id the page asked for, if it is one of the choices; else the first.
    def picked_id(key, choices)
      asked = text(key).presence&.to_i
      choices.any? { |c| c[:id] == asked } ? asked : choices.first&.dig(:id)
    end

    # The RSUs each person holds before this cycle: every earlier grant added
    # up, as RSUs are carried forward (variable pay is not). None: missing.
    def rsus_held_before(employee_ids, cycle)
      SalaryHistory.where(employee_id: employee_ids, added_on: ...cycle.raise_effective_on)
                   .where.not(review_cycle_id: cycle.id).where.not(rsu_amount: nil)
                   .group(:employee_id).sum(:rsu_amount)
    end
  end
end
