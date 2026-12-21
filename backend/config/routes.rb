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
  root "frontend#show"
  get "*path", to: "frontend#show",
               constraints: ->(request) { request.format.html? && !request.path.start_with?("/api/") }
end
