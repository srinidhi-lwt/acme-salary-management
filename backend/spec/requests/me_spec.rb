require "rails_helper"

RSpec.describe "Who the app acts as", type: :request do
  before { ReferenceData.load! }

  it "is the first user until sign-in exists: the same person named on what they record" do
    get "/api/me"

    expect(response).to have_http_status(:ok)
    expect(response.parsed_body).to eq("name" => "Meera Iyer", "role" => "HR Manager")
  end
end
