module Api
  # GET /api/pay_changes: every pay change the filters find, 50 a page.
  # GET /api/pay_changes/export: all of them, for Excel.
  class PayChangesController < ApplicationController
    HEADINGS = [ "Code", "Person", "Country", "Department", "Reason", "From", "Job before", "Job", "Currency", "Pay before",
                 "Pay after", "Change %", "Appraisal cycle", "Recorded by", "Note" ].freeze
    REASONS = { "annual_raise" => "Annual raise", "promotion" => "Promotion", "adjustment" => "Adjustment",
                "correction" => "Correction" }.freeze

    def index
      render json: PayChangeList.new(params).as_json
    end

    def export
      rows = PayChangeList.new(params).enum_for(:each_row).map do |c|
        [ c[:code], c[:full_name], c[:country], c[:department], REASONS.fetch(c[:reason]), c[:added_on],
          *c.values_at(:title_before, :job_title, :currency, :salary_before, :salary_after, :percent, :review_cycle, :recorded_by, :note) ]
      end
      send_spreadsheet("pay-changes", HEADINGS, rows)
    end
  end
end
