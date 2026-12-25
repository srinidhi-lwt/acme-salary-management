module Api
  # Who the app acts as: the person shown in the profile corner and named on
  # what they record. Until sign-in exists, the first user (Meera Iyer).
  class MeController < ApplicationController
    def show
      render json: { name: current_user.name, role: current_user.role }
    end
  end
end
