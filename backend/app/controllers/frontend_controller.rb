# Serves the built React app's page for every address that isn't the API, so
# a link straight to a person works. Its scripts and styles are plain files
# in public/ (bin/render-build puts them there). In development, Vite serves
# the app instead.
class FrontendController < ApplicationController
  def show
    index = Rails.configuration.x.frontend_index
    unless index.exist?
      return render plain: "The app isn't built yet: run npm run build in frontend/", status: :not_found
    end

    # The page names the current scripts, so browsers must not keep an old one.
    response.headers["Cache-Control"] = "no-cache"
    render body: index.read, content_type: "text/html"
  end
end
