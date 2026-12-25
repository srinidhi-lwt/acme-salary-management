# syntax=docker/dockerfile:1
# One container for the whole app, as Vercel runs it: Rails serves the API
# and the built React screens. The data lives in Supabase (DATABASE_URL),
# never in the container.

# 1. The React screens
FROM node:22-slim AS screens
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --include=dev
COPY frontend/ ./
RUN npm run build

# 2. What every Rails stage needs: Ruby and the Postgres client library
FROM ruby:4.0.10-slim AS base
WORKDIR /app/backend
ENV RAILS_ENV=production \
    BUNDLE_DEPLOYMENT=1 \
    BUNDLE_PATH=/usr/local/bundle \
    BUNDLE_WITHOUT=development:test
RUN apt-get update -qq && apt-get install --no-install-recommends -y libpq5 libyaml-0-2 \
    && rm -rf /var/lib/apt/lists/*

# 3. The gems, built with compilers that don't go into the final image
FROM base AS gems
RUN apt-get update -qq && apt-get install --no-install-recommends -y build-essential libpq-dev libyaml-dev pkg-config git \
    && rm -rf /var/lib/apt/lists/*
COPY backend/Gemfile backend/Gemfile.lock ./
RUN bundle install && rm -rf ~/.bundle "${BUNDLE_PATH}"/ruby/*/cache
COPY backend/ ./
RUN bundle exec bootsnap precompile --gemfile app/ lib/

# 4. The app
FROM base
COPY --from=gems /usr/local/bundle /usr/local/bundle
COPY --from=gems /app/backend /app/backend
COPY --from=screens /app/frontend/dist /app/frontend/dist
RUN cp -R /app/frontend/dist/assets /app/frontend/dist/*.svg public/ \
    && useradd --create-home rails && chown -R rails:rails log tmp
USER rails
ENV PORT=3000
EXPOSE 3000
CMD ["bundle", "exec", "puma", "-C", "config/puma.rb"]
