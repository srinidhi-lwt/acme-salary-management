Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check

  namespace :api do
    resources :employees, only: %i[index show update] do
      resources :salary_changes, only: %i[create]
      resource :exit, only: %i[create] do
        resource :cancellation, only: %i[create], controller: "exit_cancellations"
      end
    end
    resource :filter_options, only: %i[show]
  end

  # Every other page address opens the React app, which does its own routing.
  # An address with a file ending (/assets/old.js) is a missing file instead.
  root "frontend#show"
  get "*path", to: "frontend#show",
               constraints: ->(request) { File.extname(request.path).empty? && !request.path.start_with?("/api/") }
end
