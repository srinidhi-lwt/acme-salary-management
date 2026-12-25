module Api
  # GET /api/pay_insights?country=IN: how that country pays its people.
  # GET /api/pay_insights/export?country=IN: its pay by job, for Excel.
  class PayInsightsController < ApplicationController
    HEADINGS = [ "Country", "Department", "Job", "People", "Currency", "Middle pay", "Average pay", "Lowest pay", "Highest pay" ].freeze

    def show
      country = find_country or return
      render json: PayInsights.new(country).as_json
    end

    def export
      country = find_country or return
      departments = Department.pluck(:id, :name).to_h
      rows = PayInsights.new(country).by_job.map do |job|
        [ country.name, departments[job[:department_id]], job[:title], job[:people], country.currency, *job.values_at(:median, :average, :lowest, :highest) ]
      end
      send_spreadsheet("pay-by-job-#{country.code.downcase}", HEADINGS, rows)
    end

    private

    def find_country
      country = Country.find_by(code: text(:country))
      render json: { error: "No country with that code" }, status: :not_found unless country
      country
    end
  end
end
