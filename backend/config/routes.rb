Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check

  namespace :api do
    resources :employees, only: %i[index show] do
      get :export, on: :collection
      resources :salary_changes, only: %i[create]
    end
    resource :overview, only: %i[show] do
      get :export
    end
    resource :pay_insights, only: %i[show]
    resources :pay_changes, only: %i[index] do
      get :export, on: :collection
    end
    resource :filter_options, only: %i[show]
    resource :me, only: %i[show], controller: :me
    resources :review_cycles, only: %i[index show create] do
      member do
        get :publication
        post :publish
      end
      resources :raise_rules, only: %i[index]
      resources :raise_rule_batches, only: %i[create]
    end
  end

  # Every other page address opens the React app, which does its own routing.
  # An address with a file ending (/assets/old.js) is a missing file instead.
  root "frontend#show"
  get "*path", to: "frontend#show",
               constraints: ->(request) { File.extname(request.path).empty? && !request.path.start_with?("/api/") }
end
