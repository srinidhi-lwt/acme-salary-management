require "rails_helper"
require "tmpdir"

RSpec.describe "The React app", type: :request do
  around do |example|
    Dir.mktmpdir do |dir|
      index = Pathname(dir).join("index.html")
      index.write("<div id=\"root\"></div>")
      previous = Rails.configuration.x.frontend_index
      Rails.configuration.x.frontend_index = index
      example.run
    ensure
      Rails.configuration.x.frontend_index = previous
    end
  end

  it "opens on the list and on a link straight to a person" do
    [ "/", "/?status=on_notice", "/employees/42" ].each do |path|
      get path

      expect(response).to have_http_status(:ok)
      expect(response.media_type).to eq("text/html")
      expect(response.body).to include('<div id="root">')
    end
  end

  it "opens for link previews and other visitors that accept any kind of answer" do
    get "/employees/42", headers: { "Accept" => "*/*" }

    expect(response).to have_http_status(:ok)
    expect(response.body).to include('<div id="root">')
  end

  it "is checked for a new version on every visit, so a deploy shows at once" do
    get "/"

    expect(response.headers["cache-control"]).to include("no-cache")
  end

  it "never answers for the API or for a missing file" do
    [ "/api/nothing-here", "/assets/old-build.js" ].each do |path|
      get path

      expect(response).to have_http_status(:not_found)
      expect(response.body).not_to include('<div id="root">')
    end
  end

  it "says how to build it when it hasn't been built" do
    Rails.configuration.x.frontend_index = Pathname("/nowhere/index.html")

    get "/"

    expect(response).to have_http_status(:not_found)
    expect(response.body).to include("npm run build")
  end
end
