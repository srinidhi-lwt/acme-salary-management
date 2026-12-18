class ApplicationController < ActionController::API
  private

  # There is no sign-in yet, so the app acts as the first HR user. Every
  # change is still recorded against a real user, ready for sign-in later.
  def current_user
    @current_user ||= User.order(:id).first or raise "No users: run bin/rails db:seed"
  end
end
