# Requirements: ACME Salary Manager

*First written before any code. Trimmed to one page on 25 Dec 2026; earlier versions are in git, and the detailed pay rules moved to [02-design.md](02-design.md).*

## Goal

ACME's HR team manages pay for 10,000 employees in several countries in Excel. It is slow, easy to get wrong, and makes simple questions hard. This app lets the **HR Manager** manage pay in one place and answer how ACME pays employees.

**It works if** the HR Manager can find anyone in seconds, change pay safely, and answer these without a pivot table:

- What do we spend on salaries in India? What does a software engineer there earn?
- Which department costs the most? Is the number of employees going up, down or flat?
- Who was promoted in Sales this year? How has this employee's pay grown?

## What this app owns

It owns one thing: **pay**. Who works here and until when, ratings, and payroll belong to other ACME systems. This app reads from the first two and never edits them.

## In scope

| Feature | Why |
|---|---|
| **Employees**: search, filters, 50 a page, employees who left | Replaces scrolling a spreadsheet |
| **One employee**: pay history, growth chart, promotions, ratings | "How has their pay grown?" |
| **Record a pay change**: raise, promotion or correction, up to 30% in 12 months | Safe changes. Nothing is ever overwritten |
| **Yearly appraisal cycle**: rules by rating, country and team; review; publish | One rule per group, not 10,000 typed raises |
| **Overview**: active employees month by month; average pay, yearly total, variable pay and RSUs by country; pay by department, job and years here | The main question: how do we pay our employees? |
| **A cycle's pay changes**: who got what, by country and department | "Who got promoted in Sales?" |
| **Download to Excel** | HR still shares sheets |
| **10,000 sample employees** with realistic pay history | Tried at real size |

## Left out, and why

| Left out | Why |
|---|---|
| **Login and roles** | One user and sample data only. **Needed before real salaries go in** |
| Adding employees, exits, entering ratings | Other systems own them. A second copy would drift |
| Payslips, tax, deductions, bank transfers | That is payroll |
| Birthdays, work anniversaries, leave | HR management, not pay |
| Adding up pay across currencies | Needs an exchange-rate policy. Each country stays in its own money |
| Uploading Excel files | Useful for moving off Excel; next after login |
| Approvals, "what would a 5% raise cost?" | Need more users or a budget process; later |

## Assumptions

- **Salary** is yearly pay before tax, in the currency of the country the employee works in. Contractors count.
- The HR Manager is trusted to see all salaries. In a real company, top bosses' pay would be hidden, and nobody could change their own.
- "Today" is India's date.
