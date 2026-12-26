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
    { rating_level_id: 1, raise_percent: 0, promotion_extra_percent: null, },
    { rating_level_id: 3, raise_percent: 7, promotion_extra_percent: null, },
    { rating_level_id: 5, raise_percent: 14, promotion_extra_percent: 5, },
  ],
  countries: [],
  exceptions: [],
}
const germanyNine = {
  rating_level_ids: [5], country_ids: [3], department_ids: [], raise_percent: 12, promotion_extra_percent: 5, rsu_amount: null,
  variable_pay_amount: null,
}

const batch = (id: number, set: RuleSet, over: Partial<RuleBatch> = {}): RuleBatch => ({
  ...set, id, created_by: 'Meera Iyer', created_at: '2026-12-23T10:00:00Z', ...over,
})

const page = (cycle: ReviewCycleSummary, batches: RuleBatch[] = [], previous: Page['previous'] = null): Page => ({
  review_cycle: cycle,
  rating_levels: [
    { id: 1, score: 6, out_of: 10, label: 'Below expectations', promotion_allowed: false },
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
        default: batches[0].default.map((line) => ({ ...line, variable_pay_amount: null })),
        countries: batches[0].countries.map((line) => ({ ...line, added: { by: 'Arjun Rao', at: '2026-12-20T10:00:00Z' } })),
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

const openCountry = async (name: string) =>
  userEvent.click(await screen.findByRole('tab', { name: new RegExp(`^${name}`) }))

// The rule override form opens with its + button.
const openOverride = async () => userEvent.click(await screen.findByRole('button', { name: 'Open: Add a rule override' }))

// Opens the country's tab and its override form, and picks each part, as a person would.
type Pick = {
  ratings: number[]
  country?: string
  departments?: string[]
  raise?: string
  promo?: string
  pay?: string
  rsu?: string
}
async function pickOverride({ ratings, country = 'Germany', departments = [], raise, promo, pay, rsu }: Pick) {
  await openCountry(country)
  await openOverride()
  const choose = async (box: string, option: string | RegExp) => {
    // The picker's own text box (Mantine labels its list too).
    const input = screen.getAllByLabelText(box).find((el) => el instanceof HTMLInputElement && el.type !== 'hidden')!
    await userEvent.click(input)
    // A second pick: the first click may have closed the list again.
    if (!screen.queryByRole('option', { name: option })) await userEvent.click(input)
    await userEvent.click(await screen.findByRole('option', { name: option }))
  }
  for (const score of ratings) await choose('Rating', new RegExp(`^${score} ·`))
  for (const name of departments) await choose('Departments', name)
  if (raise) await userEvent.type(screen.getByRole('textbox', { name: 'Raise' }), raise)
  if (promo) await userEvent.type(screen.getByRole('textbox', { name: 'Promotion adds' }), promo)
  if (pay) await userEvent.type(screen.getByRole('textbox', { name: 'Variable pay' }), pay)
  if (rsu) await userEvent.type(screen.getByRole('textbox', { name: 'RSUs' }), rsu)
}

// Apply opens the review; Save rules in it sends the rules.
async function applyAndSave() {
  await userEvent.click(screen.getByRole('button', { name: 'Apply rules' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Save rules' }))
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
    expect(screen.getByTestId('pending')).toHaveTextContent('Not applied yet · changes the rules for 52 employees')

    await applyAndSave()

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
    expect(screen.getByRole('tab', { name: /^Germany/ })).toBeDisabled()
    await userEvent.click(openDefault)
    // One sentence per rating, like the overrides; no promotion box below 8.
    expect(screen.getByTestId('default-6')).toHaveTextContent('no promotion at this rating')
    expect(screen.getByTestId('default-9')).toHaveTextContent('more if promoted')
    expect(screen.queryByRole('textbox', { name: 'Rating 6 promotion adds' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /^Germany/ })).toBeEnabled()
    await userEvent.type(screen.getByRole('textbox', { name: 'Rating 6 raise' }), '0')
    expect(screen.getByText('Fill in the default for ratings 7 and 9')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apply rules' })).toBeDisabled()
    expect(posted(fetchMock)).toHaveLength(0)

    // × closes the default and clears what was typed.
    await userEvent.click(screen.getByRole('button', { name: 'Close: Default rule' }))
    expect(screen.queryByRole('textbox', { name: 'Rating 6 raise' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /^Germany/ })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Open: Add the default rule' }))
    expect(screen.getByRole('textbox', { name: 'Rating 6 raise' })).toHaveValue('')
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

  it('adds a picked exception, shows what it changes, and highlights its department and percentages', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByTestId('pending')).toHaveTextContent('✓ All applied')
    await pickOverride({ ratings: [9], country: 'Germany', departments: ['Sales'], raise: '12', promo: '6' })
    expect(screen.getByTestId('impact')).toHaveTextContent(/^Changes the rules for 12 employees$/)
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))

    const row = screen.getByTestId('exception')
    expect(row).toHaveTextContent('Override 1Everyone rated 9 in Sales gets 12% raise, +6% more if promoted.')
    expect(within(row).getByText('Sales').closest('[data-kind]')).toHaveAttribute('data-kind', 'department')
    expect(within(row).getByText('12%').closest('[data-kind]')).toHaveAttribute('data-kind', 'percent')
    // Added: the form closes, back to its + button.
    expect(screen.queryByRole('textbox', { name: 'Raise' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open: Add a rule override' })).toBeInTheDocument()

    await applyAndSave()
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(body(fetchMock).exceptions).toEqual([
      {
        rating_level_ids: [5], country_ids: [3], department_ids: [2], raise_percent: 12, promotion_extra_percent: 6, rsu_amount: null,
        variable_pay_amount: null,
      },
    ])
  })

  it('adds variable pay and RSUs, amounts for one country, to an override, keeping its raise; none in the default; sends them', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(screen.queryByRole('textbox', { name: /Rating \d+ RSUs/ })).not.toBeInTheDocument()
    await pickOverride({ ratings: [9], country: 'Germany', pay: '7000', rsu: '12000' })
    expect(screen.getByTestId('impact')).toHaveTextContent(
      /^Changes the rules for 52 employees$/,
    )
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    expect(screen.getByTestId('exception')).toHaveTextContent(
      'Everyone rated 9 in every department gets 7.000 € variable pay, 12.000 € more RSUs.',
    )
    expect(document.body).not.toHaveTextContent(/bonus/i)

    await applyAndSave()
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(body(fetchMock).default.every((d: object) => !('rsu_amount' in d))).toBe(true)
    expect(body(fetchMock).exceptions[0]).toMatchObject({
      raise_percent: null, promotion_extra_percent: null, variable_pay_amount: 7000, rsu_amount: 12000,
    })
  })

  it('says above the form what the picked people will get, crossing out what this override replaces', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [9], country: 'Germany' })
    const willGet = screen.getByTestId('will-get')
    expect(willGet).toHaveTextContent(
      'Rated 9 in every department will get 14% raise · +5% more if promoted · no variable pay · no new RSUs',
    )
    expect(willGet.querySelectorAll('[data-changed="true"]')).toHaveLength(0)

    await userEvent.type(screen.getByRole('textbox', { name: 'Raise' }), '16')
    await userEvent.type(screen.getByRole('textbox', { name: 'RSUs' }), '8000')
    expect(screen.getByTestId('was-raise')).toHaveTextContent('14%')
    expect(screen.getByTestId('was-rsu')).toHaveTextContent('none')
    expect(willGet.querySelector('[data-part="raise"]')).toHaveAttribute('data-changed', 'true')
    expect(willGet.querySelector('[data-part="raise"]')).toHaveTextContent('16% raise')
    expect(willGet.querySelector('[data-part="rsu"]')).toHaveTextContent('8.000 € more RSUs')
    expect(willGet.querySelector('[data-part="promo"]')).toHaveAttribute('data-changed', 'false')
    expect(willGet.querySelector('[data-part="pay"]')).toHaveAttribute('data-changed', 'false')
  })

  it('shows a range where the picked departments get different raises', async () => {
    // Override 1: rated 9 in Canada · Engineering gets 12%.
    const canadaEngineering = { ...germanyNine, country_ids: [1], department_ids: [1] }
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [canadaEngineering] })]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [9], country: 'Canada' })
    expect(screen.getByTestId('will-get')).toHaveTextContent(
      'Rated 9 in every department will get 12–14% raise · +5% more if promoted · no variable pay · no new RSUs',
    )
  })

  it('picks one rating per override: a second pick replaces the first', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [7, 9] })
    expect(screen.getByTestId('will-get')).toHaveTextContent(/^Rated 9 in every department/)
  })

  it('reviews every country in a table before saving: departments that differ under their rating, no people counts', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [9], country: 'Germany', departments: ['Engineering'], raise: '16' })
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    await userEvent.click(screen.getByRole('button', { name: 'Apply rules' }))

    const dialog = await screen.findByRole('dialog', { name: 'Review FY 2026–27 rules before saving' })
    expect(within(dialog).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Canada', 'Germany', 'India'])
    expect(dialog).not.toHaveTextContent(/people|person/)

    await userEvent.click(within(dialog).getByRole('tab', { name: 'Germany' }))
    const rows = within(screen.getByTestId('review-Germany')).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.textContent)).toEqual([
      '6every department0%–––',
      '7every department7%–––',
      '9every department14%+5%––',
      'Engineering16%+5%––',
    ])
    const engineering = rows[3].querySelectorAll('td')
    expect(engineering[0]).toHaveAttribute('data-differs', 'true')
    expect(engineering[1]).toHaveAttribute('data-differs', 'false')

    // Back to editing saves nothing; Save rules sends the rules.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Back to editing' }))
    expect(posted(fetchMock)).toHaveLength(0)
    await applyAndSave()
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
  })

  it('asks for no country in a country’s tab: variable pay and RSUs are always there, in its money', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [9], country: 'India' })
    expect(screen.queryByLabelText('Country')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Variable pay' }).closest('.mantine-NumberInput-root')).toHaveTextContent('₹')
    expect(screen.getByRole('textbox', { name: 'RSUs' })).toBeInTheDocument()
    // Nothing typed yet: no line under the form, and nothing to add.
    expect(screen.queryByTestId('impact')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ Add rule override' })).toBeDisabled()
  })

  it('imports the default into a country, crosses out what it changes, and saves only that', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('tab', { name: 'Germany € uses the default' }))
    expect(screen.getByText('Germany uses the default')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Import from the default' }))
    const nine = screen.getByRole('textbox', { name: 'Germany rating 9 raise' })
    expect(nine).toHaveAttribute('placeholder', '14')
    // Importing alone changes nothing.
    expect(screen.getByTestId('pending')).toHaveTextContent('✓ All applied')

    await userEvent.type(nine, '16')
    expect(screen.getByTestId('was-raise-9')).toHaveTextContent('14%')
    expect(screen.getByRole('tab', { name: 'Germany € 1 change' })).toBeInTheDocument()
    expect(screen.getByTestId('pending')).toHaveTextContent('Not applied yet · changes the rules for 52 employees')

    // Clearing it follows the default again, and the tab stays open.
    await userEvent.clear(nine)
    expect(screen.queryByTestId('was-raise-9')).not.toBeInTheDocument()
    await userEvent.type(nine, '16')
    await applyAndSave()
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(body(fetchMock).countries).toEqual([{ country_id: 3, rating_level_id: 5, raise_percent: 16, promotion_extra_percent: null }])
  })

  it('adds an override for one department straight away, with nothing to import', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await openCountry('Germany')
    expect(screen.getByText('None: every department in Germany gets the default.')).toBeInTheDocument()
    await pickOverride({ ratings: [9], departments: ['Sales'], raise: '18' })
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))

    // The rest of the country still uses the default.
    expect(screen.getByText('Germany uses the default')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Germany € 1 change' })).toBeInTheDocument()
    await applyAndSave()
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(body(fetchMock).countries).toEqual([])
    expect(body(fetchMock).exceptions).toHaveLength(1)
  })

  it('follows the default when it changes, except where the country has its own number', async () => {
    const own = { ...lastYear, countries: [{ country_id: 3, rating_level_id: 5, raise_percent: 16, promotion_extra_percent: null }] }
    fakeApi({ 15: page(draft, [batch(1, own)]) })
    renderWithProviders(<RaiseRulesPage />)

    const seven = await screen.findByRole('textbox', { name: 'Rating 7 raise' })
    await userEvent.clear(seven)
    await userEvent.type(seven, '8')
    await openCountry('Germany')
    expect(screen.getByRole('textbox', { name: 'Germany rating 7 raise' })).toHaveAttribute('placeholder', '8')
    expect(screen.getByRole('textbox', { name: 'Germany rating 9 raise' })).toHaveValue('16')
  })

  it('takes a country’s own numbers back to the default, and keeps its overrides', async () => {
    const indiaNine = { ...germanyNine, country_ids: [2] }
    const own = { ...lastYear, countries: [{ country_id: 3, rating_level_id: 5, raise_percent: 16, promotion_extra_percent: null }], exceptions: [germanyNine, indiaNine] }
    fakeApi({ 15: page(draft, [batch(1, own)]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByRole('tab', { name: 'Germany € 2 changes' })).toBeInTheDocument()
    expect(screen.getByTestId('pending')).toHaveTextContent('✓ All applied')
    await openCountry('Germany')
    await userEvent.click(screen.getByRole('button', { name: 'Go back to the default' }))
    expect(screen.getByText('Germany uses the default')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Germany € 1 change' })).toBeInTheDocument()
    expect(screen.getByTestId('exception')).toHaveTextContent('Everyone rated 9 in every department gets 12% raise')
    expect(screen.getByRole('tab', { name: 'India ₹ 1 change' })).toBeInTheDocument()
  })

  it('refuses RSUs or variable pay where there is no raise', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [6], country: 'Germany', rsu: '5000' })
    expect(screen.getByTestId('impact')).toHaveTextContent("Rating 6 gets no raise, so it can't get RSUs or variable pay")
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

    await openCountry('Germany')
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

    await openCountry('Germany')
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const raise = screen.getByRole('textbox', { name: 'Raise' })
    expect(raise).toHaveValue('12')
    await userEvent.clear(raise)
    await userEvent.type(raise, '11')
    await userEvent.click(screen.getByRole('button', { name: 'Save override 1' }))

    expect(screen.getByTestId('exception')).toHaveTextContent('gets 11%')
  })

  it('greys out a department another override already has for the picked rating', async () => {
    // Override 1: rated 9 in Germany · Engineering.
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [{ ...germanyNine, department_ids: [1] }] })]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [9] })
    const departments = screen.getAllByLabelText('Departments').find((el) => el instanceof HTMLInputElement && el.type !== 'hidden')!
    await userEvent.click(departments)
    expect(await screen.findByRole('option', { name: 'Engineering · in override 1' })).toHaveAttribute('data-combobox-disabled')
    expect(screen.getByRole('option', { name: 'Sales' })).not.toHaveAttribute('data-combobox-disabled')
  })

  it('lets an override for every department be narrowed by another for one department', async () => {
    // Override 1: rated 9 in Germany, every department.
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [germanyNine] })]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [9] })
    expect(screen.getByTestId('impact')).toHaveTextContent('Override 1 already has rating 9 in every department')
    const departments = screen.getAllByLabelText('Departments').find((el) => el instanceof HTMLInputElement && el.type !== 'hidden')!
    await userEvent.click(departments)
    await userEvent.click(await screen.findByRole('option', { name: 'Sales' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Raise' }), '9')
    expect(screen.getByTestId('impact')).toHaveTextContent(/^Changes the rules for/)
  })

  it('lets the same departments through for another rating', async () => {
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [germanyNine] })]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [7], country: 'Germany', raise: '9' })
    expect(screen.getByTestId('impact')).toHaveTextContent(/^Changes the rules for/)
    expect(screen.getByRole('button', { name: '+ Add rule override' })).toBeEnabled()
  })

  it('refuses a rating another override already has for every department', async () => {
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [germanyNine] })]) })
    renderWithProviders(<RaiseRulesPage />)

    await pickOverride({ ratings: [7], country: 'Germany', raise: '9' })
    const rating = screen.getAllByLabelText('Rating').find((el) => el instanceof HTMLInputElement && el.type !== 'hidden')!
    await userEvent.click(rating)
    await userEvent.click(await screen.findByRole('option', { name: /^9 ·/ }))
    expect(screen.getByTestId('impact')).toHaveTextContent(
      'Override 1 already has rating 9 in every department: change that override instead',
    )
    expect(screen.getByRole('button', { name: '+ Add rule override' })).toBeDisabled()
  })

  it('lists who set each rule in the audit, not beside the rules, and never shows tile counts', async () => {
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [germanyNine] })]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByText('Rules')).toBeInTheDocument()
    // One row per rule in force: the default, then each country's, by tab.
    const audit = screen.getByRole('table', { name: 'Audit' })
    const rows = within(audit).getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getAllByRole('cell')[0].textContent)).toEqual(['Default', 'Germany · Override 1'])
    // Times are India time, said so: 10:00 UTC is 15:30 IST.
    expect(rows[0]).toHaveTextContent('Meera Iyer1 Dec 2026, 15:30 IST')
    expect(rows[1]).toHaveTextContent('Arjun Rao20 Dec 2026, 15:30 IST')

    await pickOverride({ ratings: [9], country: 'India', raise: '12', promo: '5' })
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    // An override is its heading and sentence only: no who, no head count.
    expect(screen.getByTestId('exception')).not.toHaveTextContent(/Added by|Not applied yet|employees/)
    // Until it is applied, the audit lists only the rules in force.
    expect(within(screen.getByRole('table', { name: 'Audit' })).getAllByRole('row')).toHaveLength(3)
    expect(document.body).not.toHaveTextContent(/\btiles?\b|288|Rules changed/)
  })

  it('says what to know before setting rules, in one panel of sentences', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    const notes = await screen.findByRole('list', { name: 'Read before you set rules' })
    expect(within(notes).getAllByRole('listitem').map((r) => r.textContent)).toEqual([
      'Ratings are for 1 Apr 2026 – 31 Mar 2027, and the raise applies from 1 Apr 2027.',
      'Employees not rated by their manager are counted as rated 6.',
      'Employees leaving within 60 days after the raise date are not applicable for this appraisal cycle.',
      'Employees who joined after 1 Oct 2026, less than 6 months before the raise, are not applicable for this appraisal cycle.',
      "The default applies to every country and department. A country's tab changes it for that country, and a rule override there changes it for some; a later override wins where they overlap.",
      'The promotion % is added only for employees who are promoted.',
      'Employees who joined 6 to 12 months before the raise get half of everything: raise, promotion, variable pay and RSUs.',
      "Variable pay is a fixed amount in one country's money, set by a rule override in that country's tab. It is paid once and never added to the salary.",
      "RSUs are also a fixed amount in one country's money, set by a rule override in that country's tab. Each grant is added to the RSUs the employee already holds, and never to the salary.",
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

    await pickOverride({ ratings: [9], country: 'India', raise: '12', promo: '5' })
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    await applyAndSave()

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

    // A country's tab reads the same way, with nothing to press.
    await openCountry('Germany')
    expect(screen.getByTestId('exception')).toHaveTextContent('Everyone rated 9 in every department gets 12% raise')
    expect(screen.queryByRole('button', { name: /^(Edit|Remove|Open|Go back|Import)/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /^India/ }))
    expect(screen.getByText('India uses the default')).toBeInTheDocument()

    // The audit says who set each rule; it never repeats the rules.
    const audit = screen.getByRole('table', { name: 'Audit' })
    expect(within(audit).getAllByRole('row')).toHaveLength(3)
    expect(audit).not.toHaveTextContent(/14%|Sales/)
    expect(screen.queryByRole('table', { name: 'Rule sets applied' })).not.toBeInTheDocument()
  })

  it('takes you from an audit row to that rule above, lit up', async () => {
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [germanyNine] })]) })
    renderWithProviders(<RaiseRulesPage />)

    const audit = await screen.findByRole('table', { name: 'Audit' })
    expect(screen.queryByTestId('exception')).not.toBeInTheDocument()
    await userEvent.click(within(audit).getByRole('button', { name: 'Germany · Override 1' }))
    // Its country's tab opens, and the rule is lit up.
    expect(screen.getByRole('tab', { name: /^Germany/ })).toHaveAttribute('aria-selected', 'true')
    const override = screen.getByTestId('exception')
    expect(override).toHaveAttribute('id', 'rule-override-3-1')
    expect(override.getAttribute('style')).toMatch(/grape/)
  })
})
