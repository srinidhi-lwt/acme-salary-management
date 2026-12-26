module Api
  # GET /api/pay_insights?country=IN: how that country pays its employees.
  class PayInsightsController < ApplicationController
    def show
      country = Country.find_by(code: text(:country))
      return render json: { error: "No country with that code" }, status: :not_found unless country

      render json: PayInsights.new(country).as_json
    end
  end
end
