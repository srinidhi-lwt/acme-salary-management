import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RaiseRulesPage as Page, RuleBatch, RuleSet, ReviewCycleSummary } from '../../api/raiseRules'
import { renderWithProviders } from '../../test/render'
import { RaiseRulesPage } from './RaiseRulesPage'

const draft: ReviewCycleSummary = {
  id: 15, name: 'FY 2026–27', starts_on: '2026-04-01', ends_on: '2027-03-31', raise_effective_on: '2027-04-01',
  status: 'draft', reviews: 7847, in_round: 7617, batches: 0,
}
const raised: ReviewCycleSummary = {
  ...draft, id: 14, name: 'FY 2025–26', starts_on: '2025-04-01', ends_on: '2026-03-31', raise_effective_on: '2026-04-01',
  status: 'raised', batches: 1,
}

const lastYear: RuleSet = {
  default: [
    { rating_level_id: 1, raise_percent: 0, promotion_extra_percent: null, bonus_percent: 0 },
    { rating_level_id: 3, raise_percent: 7, promotion_extra_percent: null, bonus_percent: 0 },
    { rating_level_id: 5, raise_percent: 14, promotion_extra_percent: 5, bonus_percent: 0 },
  ],
  exceptions: [],
}
const germanyNine = { rating_level_ids: [5], country_ids: [3], department_ids: [], raise_percent: 12, promotion_extra_percent: 5, bonus_percent: 0 }

const batch = (id: number, set: RuleSet, over: Partial<RuleBatch> = {}): RuleBatch => ({
  ...set, id, created_by: 'Meera Iyer', created_at: '2026-12-23T10:00:00Z', ...over,
})

const page = (cycle: ReviewCycleSummary, batches: RuleBatch[] = [], previous: Page['previous'] = null): Page => ({
  review_cycle: cycle,
  rating_levels: [
    { id: 1, score: 5, out_of: 10, label: 'Did not meet expectations', promotion_allowed: false },
    { id: 3, score: 7, out_of: 10, label: 'Met some expectations', promotion_allowed: false },
    { id: 5, score: 9, out_of: 10, label: 'Beyond expectations', promotion_allowed: true },
  ],
  countries: [
    { id: 1, name: 'Canada', code: 'CA', currency: 'CAD' },
    { id: 3, name: 'Germany', code: 'DE', currency: 'EUR' },
    { id: 2, name: 'India', code: 'IN', currency: 'INR' },
  ],
  departments: [{ id: 1, name: 'Engineering' }, { id: 2, name: 'Sales' }],
  rule_set: batches[0]
    ? {
        batch_id: batches[0].id,
        default: batches[0].default,
        default_added: { by: 'Meera Iyer', at: '2026-12-01T10:00:00Z' },
        exceptions: batches[0].exceptions.map((line) => ({ ...line, added: { by: 'Arjun Rao', at: '2026-12-20T10:00:00Z' } })),
      }
    : null,
  batches,
  previous,
  rated: [
    { country_id: 3, department_id: 1, rating_level_id: 5, people: 40 },
    { country_id: 3, department_id: 2, rating_level_id: 5, people: 12 },
  ],
})

// The rule override form opens with its + button.
const openOverride = async () => userEvent.click(await screen.findByRole('button', { name: 'Open: Add a rule override' }))

// Opens the rule override form and picks each part, as a person would.
type Pick = { ratings: number[]; countries?: string[]; departments?: string[]; raise: string; promo?: string; bonus?: string }
async function pickOverride({ ratings, countries = [], departments = [], raise, promo, bonus }: Pick) {
  await openOverride()
  const choose = async (box: string, option: string | RegExp) => {
    // The picker's own text box (Mantine labels its list too).
    const input = screen.getAllByLabelText(box).find((el) => el instanceof HTMLInputElement && el.type !== 'hidden')!
    await userEvent.click(input)
    await userEvent.click(await screen.findByRole('option', { name: option }))
  }
  for (const score of ratings) await choose('Ratings', new RegExp(`^${score} ·`))
  for (const name of countries) await choose('Countries', name)
  for (const name of departments) await choose('Departments', name)
  await userEvent.type(screen.getByRole('textbox', { name: 'Raise' }), raise)
  if (promo) await userEvent.type(screen.getByRole('textbox', { name: 'Promotion adds' }), promo)
  if (bonus) await userEvent.type(screen.getByRole('textbox', { name: 'Bonus' }), bonus)
}

function fakeApi(pages: Record<number, Page>, reply = { status: 201, body: { batch_id: 2, rules_changed: 2 } as unknown }) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return Response.json(reply.body, { status: reply.status })
    if (url === '/api/review_cycles') return Response.json({ review_cycles: [draft, raised] })
    const id = Number(/review_cycles\/(\d+)/.exec(url)![1])
    return Response.json(pages[id])
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const posted = (fetchMock: ReturnType<typeof fakeApi>) => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')
const body = (fetchMock: ReturnType<typeof fakeApi>) => JSON.parse(String(posted(fetchMock)[0][1]!.body)) as RuleSet

afterEach(() => vi.unstubAllGlobals())

describe('Appraisal rules page', () => {
  it('starts a new cycle from last year’s rules, then applies them as one rule set', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [], { ...lastYear, batch_id: 1, review_cycle: 'FY 2025–26' }) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Import from the previous cycle' }))
    expect(screen.getByRole('textbox', { name: 'Rating 9 raise' })).toHaveValue('14')
    expect(screen.getByTestId('pending')).toHaveTextContent('Not applied yet · changes the rules for 52 people')

    await userEvent.click(screen.getByRole('button', { name: 'Apply rules' }))

    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(posted(fetchMock)[0][0]).toBe('/api/review_cycles/15/raise_rule_batches')
    expect(body(fetchMock)).toEqual(lastYear)
    expect(await screen.findByText('Rules applied')).toBeInTheDocument()
  })

  it('needs the whole default before applying', async () => {
    const fetchMock = fakeApi({ 15: page(draft) })
    renderWithProviders(<RaiseRulesPage />)

    // A new draft: the default starts closed, behind +; overrides come only after it.
    const openDefault = await screen.findByRole('button', { name: 'Open: Add the default rule' })
    expect(screen.queryByRole('button', { name: 'Open: Add a rule override' })).not.toBeInTheDocument()
    expect(screen.queryByText('Rule overrides')).not.toBeInTheDocument()
    await userEvent.click(openDefault)
    // One sentence per rating, like the overrides; no promotion box below 8.
    expect(screen.getByTestId('default-5')).toHaveTextContent('no promotion at this rating')
    expect(screen.getByTestId('default-9')).toHaveTextContent('more if promoted')
    expect(screen.queryByRole('textbox', { name: 'Rating 5 promotion adds' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open: Add a rule override' })).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: 'Rating 5 raise' }), '0')
    expect(screen.getByText('Fill in the default for ratings 7 and 9')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apply rules' })).toBeDisabled()
    expect(posted(fetchMock)).toHaveLength(0)

    // × closes the default and clears what was typed.
    await userEvent.click(screen.getByRole('button', { name: 'Close: Default rule' }))
    expect(screen.queryByRole('textbox', { name: 'Rating 5 raise' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open: Add a rule override' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Open: Add the default rule' }))
    expect(screen.getByRole('textbox', { name: 'Rating 5 raise' })).toHaveValue('')
  })

  it('opens a rule override with + and closes it with ×, clearing it', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByTestId('default-9')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close: Default rule' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Raise' })).not.toBeInTheDocument()
    await pickOverride({ ratings: [9], raise: '20' })
    await userEvent.click(screen.getByRole('button', { name: 'Close: Add a rule override' }))
    expect(screen.queryByRole('textbox', { name: 'Raise' })).not.toBeInTheDocument()
    await openOverride()
    expect(screen.getByRole('textbox', { name: 'Raise' })).toHaveValue('')
    // Picking is the only way in: no typing box.
    expect(screen.queryByRole('textbox', { name: 'Type it' })).not.toBeInTheDocument()
  })

  it('adds a picked exception, shows what it changes, and highlights its country, department and percentages', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByTestId('pending')).toHaveTextContent('✓ All applied')
    await pickOverride({ ratings: [9], countries: ['Germany'], departments: ['Sales'], raise: '12', promo: '6' })
    expect(screen.getByTestId('impact')).toHaveTextContent('Changes the rules for 12 people rated · 14% +5% → 12% +6%')
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))

    const row = screen.getByTestId('exception')
    expect(row).toHaveTextContent('Override 1Everyone rated 9 in Germany and Sales gets 12%, plus 6% if promoted.')
    expect(within(row).getByText('Germany').closest('[data-kind]')).toHaveAttribute('data-kind', 'country')
    expect(within(row).getByText('Sales').closest('[data-kind]')).toHaveAttribute('data-kind', 'department')
    expect(within(row).getByText('12%').closest('[data-kind]')).toHaveAttribute('data-kind', 'percent')
    // Added: the form closes, back to its + button.
    expect(screen.queryByRole('textbox', { name: 'Raise' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open: Add a rule override' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Apply rules' }))
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(body(fetchMock).exceptions).toEqual([
      { rating_level_ids: [5], country_ids: [3], department_ids: [2], raise_percent: 12, promotion_extra_percent: 6, bonus_percent: 0 },
    ])
  })

  it('adds a bonus to a rule override and to the default, and sends it; no RSU anywhere', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [9], countries: ['Germany'], raise: '14', promo: '5', bonus: '12' })
    expect(screen.getByTestId('impact')).toHaveTextContent('Changes the rules for 52 people rated · 14% +5% → 14% +5% · bonus 12%')
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    expect(screen.getByTestId('exception')).toHaveTextContent(
      'Everyone rated 9 in Germany and every department gets 14%, plus 5% if promoted, and a 12% bonus.',
    )
    expect(screen.queryByText(/RSU/)).not.toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: 'Rating 7 bonus' }), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Apply rules' }))
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(body(fetchMock).default.map((d: { bonus_percent: number }) => d.bonus_percent)).toEqual([0, 5, 0])
    expect(body(fetchMock).exceptions[0]).toEqual(expect.not.objectContaining({ rsu_amounts: expect.anything() }))
    expect(body(fetchMock).exceptions[0]).toMatchObject({ raise_percent: 14, bonus_percent: 12 })
  })

  it('refuses a bonus without a raise', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [7], raise: '0', bonus: '5' })
    expect(screen.getByTestId('impact')).toHaveTextContent('A bonus needs a raise')
    expect(screen.getByRole('button', { name: '+ Add rule override' })).toBeDisabled()
  })

  it('refuses an exception that changes nothing', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [7], raise: '7' })
    expect(screen.getByTestId('impact')).toHaveTextContent('Same as now: nothing would change')
    expect(screen.getByRole('button', { name: '+ Add rule override' })).toBeDisabled()
  })

  it('flags an exception a later one fully replaces, and can remove them', async () => {
    const both = { ...lastYear, exceptions: [germanyNine, { ...germanyNine, raise_percent: 13 }] }
    fakeApi({ 15: page(draft, [batch(1, both)]) })
    renderWithProviders(<RaiseRulesPage />)

    const [first] = await screen.findAllByTestId('exception')
    expect(first).toHaveTextContent('Fully replaced by Override 2: remove it?')

    // No up and down arrows: only Edit and remove.
    expect(screen.queryByRole('button', { name: /Move override/ })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Remove override 1' }))
    expect(screen.getAllByTestId('exception')).toHaveLength(1)
    expect(screen.getAllByTestId('exception')[0]).toHaveTextContent('gets 13%')
    expect(screen.getByRole('button', { name: 'Discard changes' })).toBeInTheDocument()
  })

  it('edits an exception in place', async () => {
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [germanyNine] })]) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const raise = screen.getByRole('textbox', { name: 'Raise' })
    expect(raise).toHaveValue('12')
    await userEvent.clear(raise)
    await userEvent.type(raise, '11')
    await userEvent.click(screen.getByRole('button', { name: 'Save override 1' }))

    expect(screen.getByTestId('exception')).toHaveTextContent('gets 11%')
  })

  it('says who added each rule, marks new ones, and never shows tile counts', async () => {
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [germanyNine] })]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByText('Rules')).toBeInTheDocument()
    expect(screen.getByTestId('exception')).toHaveTextContent(/Added by Arjun Rao · 20 Dec 2026\s*· 52 people rated/)
    expect(screen.getByText('Meera Iyer', { selector: 'b' })).toBeInTheDocument()

    await pickOverride({ ratings: [9], countries: ['India'], raise: '12', promo: '5' })
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    // A new override says nothing about who added it until it is applied.
    expect(screen.getAllByTestId('exception')[1]).not.toHaveTextContent(/Added by|Not applied yet/)
    expect(document.body).not.toHaveTextContent(/\btiles?\b|288|Rules changed/)
  })

  it('says what to know before setting rules, in one panel of sentences', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    const notes = await screen.findByRole('list', { name: 'Read before you set rules' })
    expect(within(notes).getAllByRole('listitem').map((r) => r.textContent)).toEqual([
      'Ratings are for 1 Apr 2026 – 31 Mar 2027, and the raise applies from 1 Apr 2027.',
      'People not rated by their manager are counted as rated 6.',
      'People leaving within 60 days after the raise date are not applicable for this appraisal cycle.',
      'People who joined after 1 Oct 2026, less than 6 months before the raise, are not applicable for this appraisal cycle.',
      'The default applies to every country and department; a rule override changes it for some, and a later override wins where they overlap.',
      'A bonus is a % of the yearly salary before the raise, paid once and never added to the salary.',
      'Apply saves the rules; pay changes only when you publish the cycle.',
    ])
    // Said once, in the panel: the old caption and hint lines are gone.
    expect(document.body).not.toHaveTextContent(/No raise for|The default first|Bonus: %|Left out of this cycle|is published/)
  })

  it('shows the server’s problems by default rating', async () => {
    fakeApi(
      { 15: page(draft, [batch(1, lastYear)]) },
      { status: 422, body: { errors: ['x'], field_errors: { base: [], default: { 9: ['Raise percent can have at most 2 decimals'] }, exceptions: {} } } },
    )
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [9], countries: ['India'], raise: '12', promo: '5' })
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    await userEvent.click(screen.getByRole('button', { name: 'Apply rules' }))

    expect(await within(screen.getByTestId('default-9')).findByText('Raise percent can have at most 2 decimals')).toBeInTheDocument()
  })

  it('looks back at a raised cycle: its rules read only, and its history', async () => {
    fakeApi({ 15: page(draft), 14: page(raised, [batch(7, { ...lastYear, exceptions: [germanyNine] }, { created_at: '2026-03-17T10:00:00Z' })]) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('combobox', { name: 'Appraisal cycle' }))
    await userEvent.click(screen.getByRole('option', { name: 'FY 2025–26 · Published' }))

    const notes = await screen.findByRole('list', { name: 'Notes' })
    expect(notes).toHaveTextContent('Ratings are for 1 Apr 2025 – 31 Mar 2026, and the raise applies from 1 Apr 2026.')
    expect(notes).not.toHaveTextContent(/Apply saves/)
    expect(screen.getByRole('heading', { name: 'Appraisal rules' }).parentElement).toHaveTextContent('Appraisal rulesPublished')
    expect(document.body).not.toHaveTextContent(/🔒|final|counted as 6/)
    expect(screen.queryByRole('textbox', { name: 'Rating 9 raise' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Apply rules' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.getByTestId('default-9')).toHaveTextContent('Everyone rated 9 · Beyond expectationsgets14%raise·+5% more if promoted')

    const history = screen.getByRole('table', { name: 'Rule sets applied' })
    expect(history).toHaveTextContent('Default + Override 1Meera Iyer17 Mar 2026In force')
    expect(history).not.toHaveTextContent('Shown above')
    await userEvent.click(within(history).getByRole('button', { name: '▸ Default + Override 1' }))
    expect(within(history).getByLabelText('Default')).toHaveTextContent('Everyone rated 9 · Beyond expectationsgets14%raise')
  })

  it('opens any rule set, older ones too, as one sentence per rating, with its overrides below', async () => {
    const older = batch(6, { default: lastYear.default.map((d) => (d.rating_level_id === 5 ? { ...d, bonus_percent: 10 } : d)), exceptions: [germanyNine] })
    fakeApi({ 15: page(draft, [batch(7, lastYear), older]) })
    renderWithProviders(<RaiseRulesPage />)

    const history = await screen.findByRole('table', { name: 'Rule sets applied' })
    await userEvent.click(within(history).getByRole('button', { name: '▸ Default + Override 1' }))

    // The default reads as one sentence per rating, like the editor.
    const rows = Array.from(within(history).getByLabelText('Default').children).map((row) => row.textContent)
    expect(rows).toEqual([
      '5Everyone rated 5 · Did not meet expectationsgets0%raise',
      '7Everyone rated 7 · Met some expectationsgets7%raise',
      '9Everyone rated 9 · Beyond expectationsgets14%raise·+5% more if promoted·bonus 10% of the yearly salary, paid once',
    ])
    expect(within(history).queryByRole('table', { name: 'Default' })).not.toBeInTheDocument()
    expect(within(history).getByText('Germany').closest('[data-kind]')).toHaveAttribute('data-kind', 'country')
    expect(history).not.toHaveTextContent(/DEFAULT|→/)
  })
})
