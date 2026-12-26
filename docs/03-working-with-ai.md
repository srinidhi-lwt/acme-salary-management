# How AI was used

Built with Claude Code. I decided what to build and how pay should work; the AI wrote most of the code and tests; I tried each step and sent it back when it was wrong. AI-written commits say so (`Co-Authored-By`).

## How each piece was made

```mermaid
flowchart LR
  A[Discuss] --> B[Picture of the design] --> C[I approve or change it] --> D[Build with tests] --> E[I try it] -->|not right| A
```

## Prompts that shaped the app

These are my own words, shortened with "…" where long.

**Scope**
> Why should HR see how much money is going from the company for every month? Is that required?

Monthly cash flow was left out. It is a finance question.

> This is a salary management service. Our assumption is joining and leaving, ratings, and the payroll is in other systems which connect to this system.

This settled what the app owns, and what it only reads.

**Data**
> We must not be editing the table or updating the table. Should be creating new rows, make sense?

Pay history became add-only, and the database now enforces it.

**Pay rules**
> The maximum change that one can make is about 30%. … If the salary goes down or up by more than 30% then show the input in red with error below it.

> If manager has not put any ratings then default ratings will be 6.

**The appraisal cycle**
> If you have 5 countries tell me how many countries we have, how many departments we have, and how a person can keep adding a rule for every tile. Just calculate how many tiles there are.

288 at the time, so the first design was dropped for one default plus a few overrides.

> What if there is an error in between? Will it roll back everything? Check this for 15,000 people.

Publishing became all or nothing, with a test that breaks it part way.

**Simplicity**
> I don't understand why there will be a scenario where someone gets a bonus but not an increase in yearly salary. … Please remove the scenario.

> When you override it should get scratched. That is more intuitive, right?

**One tab per country**
> There is a default rule. … You can import from the default for any given country in multiple tabs. In that tab for that particular country, you can override for that particular department.

One long list of overrides became a tab per country, so variable pay and RSUs always have their currency.

> If I use the default, but I need to override for one department in a country, I will not have to import from the default. … Can directly add an override, right?

The AI's first version made HR import before adding an override. That step was taken out.

**One word for one thing**
> Please have one term every time. It is not "people," it's "employee."

## Where the AI got it wrong

A separate AI review tested the finished app and found problems the first build had missed:

| Found | Now |
|---|---|
| Four 30% raises in one month all saved | 30% covers 12 months |
| One person's pay change stopped everyone's raises | They are set aside |
| A date like 32/13/2026 gave a system error | A clear message |

The review was wrong once too. It said publishing took 11 seconds. Measured again on a properly loaded database, it takes 1, so nothing was changed.
