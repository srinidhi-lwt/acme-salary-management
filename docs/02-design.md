# Design notes

## How it fits together

```mermaid
flowchart LR
  HR([HR Manager]) --> UI[React screens]
  UI -->|/api| API[Rails API]
  API --> DB[(Postgres)]
  JL[Joining and Leaving] -.->|employees, last day| DB
  PM[Performance management] -.->|ratings| DB
  subgraph One container on Vercel
    UI
    API
  end
```

Dotted lines are other ACME systems. Here, sample data and a ratings file stand in for them.

## Data

```mermaid
erDiagram
  COUNTRY ||--o{ EMPLOYEE : "works in"
  DEPARTMENT ||--o{ JOB_TITLE : has
  EMPLOYEE ||--o{ SALARY_HISTORY : "is paid"
  JOB_TITLE ||--o{ SALARY_HISTORY : "at the time"
  REVIEW_CYCLE |o--o{ SALARY_HISTORY : "gave the raise"
  USER ||--o{ SALARY_HISTORY : recorded
  REVIEW_CYCLE ||--o{ PERFORMANCE_REVIEW : has
  EMPLOYEE ||--o{ PERFORMANCE_REVIEW : "rated in"
  REVIEW_CYCLE ||--o{ RAISE_RULE_BATCH : "rules applied"
  RAISE_RULE_BATCH ||--o{ RAISE_RULE_LINE : "as typed"
  RAISE_RULE_LINE ||--o{ RAISE_RULE : "worked out"
```

Someone's pay today is their latest `salary_histories` line dated today or earlier. It is worked out, never stored twice.

## Decisions and what they cost

| Decision | Why | Cost |
|---|---|---|
| Pay history is only ever added to; database triggers refuse changes | An honest record, even against a bug or a direct edit | A mistake needs a correction line, not an edit |
| Today's pay is worked out from history | Can't disagree with the history | A slightly harder query |
| Each country stays in its own currency | No made-up exchange rate | No company-wide total |
| Publishing is one transaction | All raises or none | Must stay quick (see below) |
| Employees who can't be worked out are set aside | One employee shouldn't stop 7,000 raises | HR checks those few by hand |
| Publishing early gives a warning, not a block | HR may have a reason | Someone who then resigns keeps the raise on record |
| One Overview page, with average pay only | One place to look, one figure to explain | A few very high salaries pull the average up |
| Rules saved as typed *and* worked out per country, team and rating | Shows who set what, and publishes from plain rows | Two tables |
| Postgres, after starting on SQLite | The host keeps no files between runs | A local Postgres to install |
| One container for screens and API | One address, one deploy | They can't be scaled apart |
| CSV for Excel downloads | Opens in Excel, no extra library | No formatting |

**Known gap:** two users changing the same employee's pay in the same second aren't checked against each other. It was left out on purpose, as there is one user.

## Pay rules

**Changes HR records**
- Start on the 1st of a month, from 2 months back to 3 ahead, never before the latest line.
- Raises and promotions can add up to 30% in any 12 months. Appraisal raises don't count. A raise that was corrected counts as corrected.
- A correction is within 30% either way, needs a note, and is the only way pay goes down.
- Once a last working day is known, or while a change is upcoming, only a correction is allowed.

**Appraisal cycles**
- Run April to March, are published oldest first, and raise pay from the next 1 April.
- Cover full-time employees. No rating counts as 6. A promotion needs 8 or more.
- Joined 6 to 12 months before the raise: half. Under 6 months, or leaving within 60 days after it: not in the cycle.
- The default sets the raise and promotion % per rating. A country can change it in its own tab; what it doesn't change follows the default. Overrides there are for one rating and some departments, change only the parts they name, and the last one wins.
- RSUs and variable pay are fixed amounts for one country, and never part of the salary.
- Set aside for HR: already has pay from the raise date, no pay recorded, or promoted past the top title.

## Speed

Measured on a laptop with 10,000 employees and about 44,000 pay lines (51,000 after publishing):

| What | Time |
|---|---|
| Overview, and one country's pay | about 0.1 s each |
| Pay changes, one page | about 0.1 s |
| Download every pay change | 1.6 s |
| Publish 7,385 raises | 1 s |
| Load the sample data | about 5 s |

Lists are paged and totals are added up in the database. Everything is worked out when asked; at this size nothing needs a cache or a background job.

## Later

Login first, then uploading Excel files, approvals, and trying out a raise before deciding.
