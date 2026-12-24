# Requirements: ACME Salary Management

> One-page requirements, written before any code.

## Goal

ACME's HR team manages salary data for 10,000 employees across several countries in Excel. This is slow, error-prone, and makes simple questions hard to answer, such as *"What do we pay engineers in India?"* or *"How has this person's pay grown?"*.

We will build a web app that lets the **HR Manager** (the single persona) **manage** salary data in one place and **understand** how the organization pays people. The HR Manager sees actual salaries: deciding and reviewing pay is their job.

ACME already runs systems for **joining and leaving**, **payroll** and **performance management**. This app is built on top of them: it reads who works here (and until when) and their ratings, and it owns one thing, each person's pay.

**Success looks like:** the HR Manager can find any employee in seconds, record a salary change safely, and answer common pay questions without building a pivot table.

## Scope and features

| # | Feature | Why it matters to the HR Manager | Priority |
|---|---------|----------------------------------|----------|
| F1 | **Employee directory**: one search box for name, email or employee code (42 finds ACM-00042); filter by status (active by default, on notice, left, all), country, department, job title (narrowed to the chosen departments), employment type and years at ACME; sort by name or joining date, and by salary when one country is chosen; 50 a page on the server; filters kept in the page address | Replaces scrolling through Excel; must stay fast with 10,000 rows | Must |
| F2 | **View employees**: each person's details page with their record, pay and history. People are **added and changed in the Joining and Leaving system**: name, email, country, employment type, joining date and last working day are read here and never edited (an Edit details form was built first, then removed when we settled this). The employee code (ACM-00042) comes from the record number and the currency from the country; job title and pay change only through a pay change | One source of truth for who works here; no second copy to drift | Done |
| F3 | **Leavers, from the Joining and Leaving system**: each person's **last working day** is read from that system (empty while they stay; the sample data fills it). Up to and including that day the person is active, tagged *On notice*; from the next day, *Left*. Nobody is deleted: record and pay history are kept, and once a last working day is known only corrections can change pay. People on notice or who have left are left out of an appraisal cycle. (Record exit and Cancel exit were built first, as append-only exit events, then removed when we settled that exits belong to that system) | People leave, but their history must not disappear; past headcount stays correct | Done |
| F4 | **Salary history**: salary is never overwritten. HR records a *salary change* with **Record pay change** (Done): reason (Annual raise, Promotion or Correction; Adjustment is no longer offered, old adjustment lines stay as saved), the month it applies from (saved as the 1st, from 2 months back to 3 months ahead, never before the latest line; a line dated ahead is *Upcoming* and today's salary stays the line before it until that date; while a change is upcoming only a correction to it can be recorded), the new salary and a note (needed for a correction). A raise or promotion is up to 30% more; a correction is within 30% either way and is the only way pay goes down; a promotion moves to a higher title in the same department; once a last working day is known, only a correction. The current salary is the latest change dated on or before today. Pay history shows who recorded each line and on which day; the list's column is *Current yearly salary*. Salary history is append-only: a change only adds an entry, nothing earlier is touched, and the database refuses any change, deletion or back-dated entry; a mistake is fixed with a new *Correction* entry. Every entry names the HR user who recorded it; when and by whom it was replaced is the next entry's date and recorder | Pay decisions keep an honest audit trail; spreadsheets lose it | Must |
| F5 | **Country insights**: headcount, min / max / average / median salary, total yearly payroll | The brief's core question: how do we pay people in each country? | Must |
| F6 | **Job title within a country**: average salary and headcount per job title | Fair pay for a role in a location: the most common real question | Must |
| F7 | **Seed script**: 10,000 repeatable employees built from `first_names.txt` + `last_names.txt`, each with a realistic salary history. Batched inserts, runs in seconds | Engineers run it often, and reviewers can try the app at real size | Must |
| F8 | **Salary growth chart** on each employee, with promotions marked and counted | *"How has this person grown, and how often were they promoted?"* | Should |
| F9 | **Department, progression and tenure insights** per country: pay by department; promotions, adjustments and average raise % in the last 12 months (corrections excluded); how many people have completed 1, 3, 5, 6 and 10+ years, and what they earn | Where payroll goes, whether people progress, and who has stayed long | Should |
| F10 | **Organization growth**: people joining and leaving each month, with headcount month by month; filter by country and department | Is the organization growing, and where are people leaving? | Should |
| F11 | **Pay changes list**: every salary change across the organization, filtered by reason, country, department and date, e.g. "all adjustments in the last 12 months" | Check adjustments and corrections, and spot patterns such as one team needing repeated retention raises | Should |
| F12 | **Former employees** filter in the directory (built early, as the Status filter in F1) | Look up people who have left | Done |
| F13 | **Appraisal rules for the yearly appraisal cycle**: appraisal cycles run April to March and are *draft* until published; **HR creates a cycle** for this financial year or next (*Create new appraisal cycle*), and its ratings are read from **Performance management's ratings file** (`db/performance_ratings.csv`, seeded; it holds the 20 play people's FY 2026–27 ratings); each full-time person's rating (5 to 10 out of 10) and promotion come from the **Performance management system** and are read here (seeded); a promotion goes only with 8 or more. **A full-time person with no rating from their manager counts as rated 6**, not promoted; this applies to draft cycles, while published cycles stay as they were published. The Appraisal rules page (in its "Read before you set rules" panel) and the publish preview say so. On the *Appraisal rules* screen HR sets, per cycle, a **default** per rating for every country and department: the **raise %**, for 8 to 10 the **promotion %** (added only for people who are promoted) and **RSUs** (a % of the yearly salary before the raise). Then **rule overrides** for some ratings, countries and departments, picked as one sentence like the default: an override sets only the parts it names (an empty box keeps what comes before), and a later override wins where they overlap. **Variable pay** is a fixed amount in one country's money, so only an override for exactly one country can set it. RSUs and variable pay need a raise; both are paid once and never added to the salary. People who joined 6 to 12 months before the raise get half of every part. (The year-end bonus % was removed.) The scenarios HR gave (ratings 5 to 10, promoted or not, half, on notice) are tested one by one in `backend/spec/models/appraisal_scenarios_spec.rb`. **Apply** saves the whole rule set as one batch, and a rule row for each of the 288 country, department and rating combinations whose raise changes; earlier batches are kept. An **Audit** table lists each rule in force (Default, then Override 1, 2…) with who set it and when; a click shows that rule above. A new cycle can import the previous cycle's rules (*Import from the previous cycle*); earlier cycles show how their rules were set, read only. Nothing is edited or deleted, and a published cycle's rules can't change. Applying a rule changes no pay yet: **Publish** turns the rules into pay lines. Each person's page lists their ratings, and pay lines from a cycle name it | One rule per group instead of 10,000 hand-typed raises, with a record of every rule set | Done |

### Employee record

From the Joining and Leaving system, read only: full name, email (unique), date of joining, employment type (Full-time / Contractor), country of employment and last working day (empty while they stay). Worked out here: employee code, currency (from the country), status (Active / On notice / Left, from the last working day), and department and job title (from the latest pay line). Owned here: salary history.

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
- **Systems around this app**: joining and leaving, payroll and performance management already exist at ACME. We assume their data reaches this app directly (in the sample data, the seed plays their part): people and last working days from joining and leaving, ratings from performance management. This app never changes that data.
- **Tenure** ("years at ACME") is completed years since the date of joining, counted to today, or to the last working day once it has passed.

## Deliberately left out, and why

| Left out | Reason |
|----------|--------|
| **Adding people, editing their details, recording exits** | The Joining and Leaving system owns who works here and until when. A second place to change it would drift out of step; this app reads it. |
| **Entering ratings and promotions** | The Performance management system owns them; this app reads them for the appraisal cycle. |
| **Ad hoc raises, corrections and mid-year promotions inside an appraisal cycle** (for now) | Publish turns a cycle's rules into pay lines; how one-off changes relate to a cycle comes next. |
| **Tax sheets, deductions, payslips** | That is payroll, not salary management. Tax rules differ by country and change every year; a rough calculator would be wrong for real people. This app could feed a payroll system later. |
| **PAN or other national IDs** | Highly sensitive personal data in a different format per country, and not needed to answer pay questions. Storing it would require encryption, masking and access control. |
| **Monthly cash outflow, cross-country money totals** | A finance question, not an HR one. It needs bonuses, exits and employer costs that we don't store, and adding INR to USD needs an exchange-rate policy. |
| **Login and roles** | One persona, and time is limited. **Required before any real salary data goes in** (for example, recruiters should not see pay); first item on the roadmap. |
| **Excel / CSV import and export** | Valuable for moving off Excel, but cut for time. Second item on the roadmap. |
| **Benefits; vesting RSUs and turning their value into shares** | Payroll owns vesting and the share count; this app records each RSU grant's value (and variable pay) on the cycle's pay line. |
| **Approvals, notifications** | These need multiple users and workflows, which don't fit a single-HR-Manager tool. |
| **Birthday emails** | Employee engagement, not salary management. Needs date of birth (sensitive personal data, and many people prefer not to share it), an email service and scheduled jobs. Fits an HR engagement tool. |

## Non-functional requirements

- **Fast**: list and insights respond well under 1 second at 10,000 employees, using server-side pagination and SQL aggregation.
- **Correct**: core rules (validation, salary history, promotions, statistics) covered by fast, deterministic unit tests.
- **Simple to try**: a live link with 10,000 sample employees, so reviewers need no setup; local setup in a few commands for running tests and the seed.
- **Deployed**: publicly accessible, with a short video demo.
