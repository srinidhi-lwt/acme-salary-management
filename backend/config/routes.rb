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
end
