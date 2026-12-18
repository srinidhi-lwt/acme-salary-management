# Requirements: ACME Salary Management

> One-page requirements, written before any code.

## Goal

ACME's HR team manages salary data for 10,000 employees across several countries in Excel. This is slow, error-prone, and makes simple questions hard to answer, such as *"What do we pay engineers in India?"* or *"How has this person's pay grown?"*.

We will build a web app that lets the **HR Manager** (the single persona) **manage** salary data in one place and **understand** how the organization pays people. The HR Manager sees actual salaries: deciding and reviewing pay is their job.

**Success looks like:** the HR Manager can find any employee in seconds, record a salary change safely, and answer common pay questions without building a pivot table.

## Scope and features

| # | Feature | Why it matters to the HR Manager | Priority |
|---|---------|----------------------------------|----------|
| F1 | **Employee directory**: one search box for name, email or employee code (42 finds ACM-00042); filter by status (active by default, on notice, left, all), country, department, job title (narrowed to the chosen departments), employment type and years at ACME; sort by name or joining date, and by salary when one country is chosen; 50 a page on the server; filters kept in the page address | Replaces scrolling through Excel; must stay fast with 10,000 rows | Must |
| F2 | **Add, view and edit employees**, with validation. The employee code (ACM-00042) is assigned automatically and the currency is set from the country. **Edit details** (Done): only the full name and email are edited, in place on the employee row (name up to 120 characters; email valid, lower case and not used by anyone else); allowed while active or on notice, not once someone has left. Country never changes (a new country means new pay); job title, pay and employment type change through a pay change; code and joining date are fixed | Clean, consistent data; no typos in cells | Must |
| F3 | **Record exit** in place of delete. HR records it during the notice period: the last working day is today up to 60 days ahead, or only 1 week either side of today when someone was let go or their contract ended (one tick). Up to and including that day the person stays active, tagged *On notice*; from the next day, *Left*. Saved with who recorded it, when, and an optional note (the full reason belongs in the HR system). While on notice the exit can be cancelled (e.g. resignation withdrawn), with a yes/no check. Exits are append-only events: recording and cancelling each add a row, the database refuses any change or deletion, and the details page shows the full exit history. Record and pay history are kept; only corrections can change pay after an exit is recorded | People leave, but their history must not disappear; past headcount stays correct | Done |
| F4 | **Salary history**: salary is never overwritten. HR records a *salary change* with **Record pay change** (Done): reason (Annual raise, Promotion or Correction; Adjustment is no longer offered, old adjustment lines stay as saved), the month it applies from (saved as the 1st, from 2 months back to 3 months ahead, never before the latest line; a line dated ahead is *Upcoming* and today's salary stays the line before it until that date; while a change is upcoming only a correction to it can be recorded), the new salary and a note (needed for a correction). A raise or promotion is up to 30% more; a correction is within 30% either way and is the only way pay goes down; a promotion moves to a higher title in the same department; once an exit is recorded, only a correction. The current salary is the latest change dated on or before today. Pay history shows who recorded each line and on which day; the list's column is *Current yearly salary*. Salary history is append-only: a change only adds an entry, nothing earlier is touched, and the database refuses any change, deletion or back-dated entry; a mistake is fixed with a new *Correction* entry. Every entry names the HR user who recorded it; when and by whom it was replaced is the next entry's date and recorder | Pay decisions keep an honest audit trail; spreadsheets lose it | Must |
| F5 | **Country insights**: headcount, min / max / average / median salary, total yearly payroll | The brief's core question: how do we pay people in each country? | Must |
| F6 | **Job title within a country**: average salary and headcount per job title | Fair pay for a role in a location: the most common real question | Must |
| F7 | **Seed script**: 10,000 repeatable employees built from `first_names.txt` + `last_names.txt`, each with a realistic salary history. Batched inserts, runs in seconds | Engineers run it often, and reviewers can try the app at real size | Must |
| F8 | **Salary growth chart** on each employee, with promotions marked and counted | *"How has this person grown, and how often were they promoted?"* | Should |
| F9 | **Department, progression and tenure insights** per country: pay by department; promotions, adjustments and average raise % in the last 12 months (corrections excluded); how many people have completed 1, 3, 5, 6 and 10+ years, and what they earn | Where payroll goes, whether people progress, and who has stayed long | Should |
| F10 | **Organization growth**: people joining and leaving each month, with headcount month by month; filter by country and department | Is the organization growing, and where are people leaving? | Should |
| F11 | **Pay changes list**: every salary change across the organization, filtered by reason, country, department and date, e.g. "all adjustments in the last 12 months" | Check adjustments and corrections, and spot patterns such as one team needing repeated retention raises | Should |
| F12 | **Former employees** filter in the directory (built early, as the Status filter in F1) | Look up people who have left | Done |

### Employee record

Employee code, full name, email (unique), department, job title, date of joining, employment type (Full-time / Contractor), country of employment, currency (set from the country), status (Active / On notice / Left, from the last working day), last working day, who recorded the exit and when, an exit note, and salary history.

### Salary changes

| Reason | What changes |
|--------|--------------|
| Joining | First salary and job title |
| Annual raise | Salary only |
| **Promotion** | Salary **and** job title. A pay rise without a new title is a raise, not a promotion |
| **Adjustment** | Salary only, outside the yearly cycle: a real raise agreed by management, e.g. to keep an unhappy employee, match an offer or fix unfair pay. Needs a note |
| Correction | Fixes a data mistake, e.g. a missing zero. The wrong entry stays visible. Needs a note. Not counted as a raise in any insight |

Management decides pay; the HR Manager records agreed changes and checks them. Approvals inside the app are out of scope.

## Definitions and assumptions

- **Salary** means yearly gross base pay (before tax) in the employee's local currency. For contractors it is their yearly contract value: they are paid by the company, so they are included, and every view can be filtered by employment type.
- **Country** means the country where the person is employed and paid, not where they live. Launch countries: India (INR), United States (USD), United Kingdom (GBP), Germany (EUR), Canada (CAD), Singapore (SGD).
- Countries, departments and job titles come from **fixed lists**, so "Sr. Engineer" and "Senior Engineer" never split a statistic.
- **All money figures stay within one country**, so no exchange rates are needed. Headcounts can be compared across countries.
- **Tenure** ("years at ACME") is completed years since the date of joining, counted to today, or to the last working day once it has passed.

## Deliberately left out, and why

| Left out | Reason |
|----------|--------|
| **Tax sheets, deductions, payslips** | That is payroll, not salary management. Tax rules differ by country and change every year; a rough calculator would be wrong for real people. This app could feed a payroll system later. |
| **PAN or other national IDs** | Highly sensitive personal data in a different format per country, and not needed to answer pay questions. Storing it would require encryption, masking and access control. |
| **Monthly cash outflow, cross-country money totals** | A finance question, not an HR one. It needs bonuses, exits and employer costs that we don't store, and adding INR to USD needs an exchange-rate policy. |
| **Login and roles** | One persona, and time is limited. **Required before any real salary data goes in** (for example, recruiters should not see pay); first item on the roadmap. |
| **Excel / CSV import and export** | Valuable for moving off Excel, but cut for time. Second item on the roadmap. |
| **Bonuses, equity, benefits** | Different compensation components; base salary answers the brief's questions. |
| **Approvals, notifications** | These need multiple users and workflows, which don't fit a single-HR-Manager tool. |
| **Birthday emails** | Employee engagement, not salary management. Needs date of birth (sensitive personal data, and many people prefer not to share it), an email service and scheduled jobs. Fits an HR engagement tool. |

## Non-functional requirements

- **Fast**: list and insights respond well under 1 second at 10,000 employees, using server-side pagination and SQL aggregation.
- **Correct**: core rules (validation, salary history, promotions, statistics) covered by fast, deterministic unit tests.
- **Simple to try**: a live link with 10,000 sample employees, so reviewers need no setup; local setup in a few commands for running tests and the seed.
- **Deployed**: publicly accessible, with a short video demo.
