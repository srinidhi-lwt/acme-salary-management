module Api
  # GET /api/overview: active employees month by month, and pay by country.
  class OverviewsController < ApplicationController
    HEADINGS = [ "Country", "Department", "Job", "Employees", "Currency", "Average pay", "Lowest pay", "Highest pay" ].freeze

    def show
      render json: CompanyOverview.new.as_json
    end

    # GET /api/overview/export: pay by job in every country, for Excel.
    def export
      departments = Department.pluck(:id, :name).to_h
      rows = Country.order(:name).flat_map do |country|
        PayInsights.new(country).by_job.map do |job|
          [ country.name, departments[job[:department_id]], job[:title], job[:employees], country.currency, *job.values_at(:average, :lowest, :highest) ]
        end
      end
      send_spreadsheet("pay-by-job", HEADINGS, rows)
    end
  end
end
