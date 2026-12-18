module Api
  # The choices for the employee list filters, read from the list tables
  # so the screen never hard-codes countries, departments or job titles.
  class FilterOptionsController < ApplicationController
    def show
      render json: {
        countries: Country.order(:name).map { |c| { code: c.code, name: c.name, currency: c.currency } },
        departments: Department.includes(:job_titles).order(:name).map do |department|
          {
            id: department.id,
            name: department.name,
            job_titles: department.job_titles.map { |t| { id: t.id, title: t.title, level: t.level } }
          }
        end
      }
    end
  end
end
