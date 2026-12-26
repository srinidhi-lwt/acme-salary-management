# ACME Salary Manager

A web app for an HR Manager to manage pay for 10,000 employees in six countries, and answer how the company pays them.

**Try it:** https://acme-salary-manager-jet.vercel.app (sample employees only)

## What you can do

- **Overview**: active employees month by month, and pay by country, department, job and years here
- **Employees & salaries**: find anyone, see their pay history, record a pay change
- **Pay changes**: every raise, promotion and correction
- **Appraisal cycles and rules**: set raises by rating, review them, publish them all at once
- **Download to Excel** from the lists

**No login, on purpose.** There is one user and only made-up data. Anyone with the link can change the sample data. Login is required before real salaries go in.

## Read more

| | |
|---|---|
| [Requirements](docs/01-requirements.md) | One page: goal, scope, what's left out and why |
| [Design notes](docs/02-design.md) | Diagrams, decisions and their cost, pay rules, speed |
| [How AI was used](docs/03-working-with-ai.md) | Prompts, and where the AI got it wrong |
| [Early drafts](docs/drafts/README.md) | Pages used to agree on ideas before building |
| [Demo script](docs/04-demo-script.md) | What the video shows |

## Run it yourself

You need Ruby 4.0.10, Node 22 and Postgres running locally.

```sh
# The API, on port 3000. The first db:prepare also loads the 10,000 employees.
cd backend
bundle install
bin/rails db:prepare
bin/rails server

# The screens, on http://localhost:5173, in a second terminal
cd frontend
npm ci
npm run dev
```

To start over with fresh sample data, run `bin/rails db:seed` in `backend/`. It **replaces** all employees and pay.

## Tests

```sh
cd backend && bundle exec rspec && bundle exec rubocop
cd frontend && npm test && npx tsc -b && npm run lint
```

## Built with

Rails 8.1 (API) · React 19, TypeScript, Mantine · Postgres · one container on Vercel, with the database on Supabase
