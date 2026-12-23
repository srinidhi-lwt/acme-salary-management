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
    { rating_level_id: 1, raise_percent: 0, promotion_extra_percent: null, bonus_percent: 0, rsu_amounts: {} },
    { rating_level_id: 3, raise_percent: 7, promotion_extra_percent: null, bonus_percent: 0, rsu_amounts: {} },
    { rating_level_id: 5, raise_percent: 14, promotion_extra_percent: 5, bonus_percent: 0, rsu_amounts: {} },
  ],
  exceptions: [],
}
const germanyNine = { rating_level_ids: [5], country_ids: [3], department_ids: [], raise_percent: 12, promotion_extra_percent: 5, bonus_percent: 0, rsu_amounts: {} }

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

describe('Raise rules page', () => {
  it('starts a new cycle from last year’s rules, then applies them as one rule set', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [], { ...lastYear, batch_id: 1, review_cycle: 'FY 2025–26' }) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Start from FY 2025–26’s rules' }))
    expect(screen.getByRole('textbox', { name: 'Rating 9 raise' })).toHaveValue('14%')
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

    await userEvent.type(await screen.findByRole('textbox', { name: 'Rating 5 raise' }), '0')
    expect(screen.getByText('Fill in the default for ratings 7 and 9')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apply rules' })).toBeDisabled()
    expect(posted(fetchMock)).toHaveLength(0)
  })

  it('adds a typed exception, shows what it changes, and highlights its country, department and percentages', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByTestId('pending')).toHaveTextContent('✓ All applied')
    await userEvent.type(screen.getByRole('textbox', { name: 'Type it' }), 'rating 9 in Germany and Sales gets 12% +6')
    expect(screen.getByTestId('impact')).toHaveTextContent('Changes the rules for 12 people rated · 14% +5% → 12% +6%')
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))

    const row = screen.getByTestId('exception')
    expect(row).toHaveTextContent('#1Everyone rated 9 in Germany and Sales gets 12%, plus 6% if promoted.')
    expect(within(row).getByText('Germany').closest('[data-kind]')).toHaveAttribute('data-kind', 'country')
    expect(within(row).getByText('Sales').closest('[data-kind]')).toHaveAttribute('data-kind', 'department')
    expect(within(row).getByText('12%').closest('[data-kind]')).toHaveAttribute('data-kind', 'percent')
    expect(screen.getByRole('textbox', { name: 'Type it' })).toHaveValue('')

    await userEvent.click(screen.getByRole('button', { name: 'Apply rules' }))
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(body(fetchMock).exceptions).toEqual([
      { rating_level_ids: [5], country_ids: [3], department_ids: [2], raise_percent: 12, promotion_extra_percent: 6, bonus_percent: 0, rsu_amounts: {} },
    ])
  })

  it('adds a bonus % and an RSU amount to a rule override and to the default, and sends them', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.type(await screen.findByRole('textbox', { name: 'Type it' }), 'rating 9 in Germany gets 14% +5 bonus 12 rsu 60k')
    expect(screen.getByRole('textbox', { name: 'RSU in Germany' })).toHaveValue('€60,000')
    expect(screen.queryByRole('textbox', { name: 'RSU in India' })).not.toBeInTheDocument()
    expect(screen.getByTestId('impact')).toHaveTextContent('Changes the rules for 52 people rated · 14% +5% → 14% +5% · bonus 12% · RSU 60.000 €')
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    expect(screen.getByTestId('exception')).toHaveTextContent(
      'Everyone rated 9 in Germany and every department gets 14%, plus 5% if promoted, a 12% bonus and an RSU grant of 60.000 €.',
    )

    await userEvent.type(screen.getByRole('textbox', { name: 'Rating 7 bonus' }), '5')
    await userEvent.type(screen.getByRole('textbox', { name: 'Rating 9 RSU in India' }), '10000000')
    expect(screen.getByRole('textbox', { name: 'Rating 9 RSU in India' })).toHaveValue('₹1,00,00,000')
    await userEvent.click(screen.getByRole('button', { name: 'Apply rules' }))
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(body(fetchMock).default.map((d: { bonus_percent: number; rsu_amounts: object }) => [d.bonus_percent, d.rsu_amounts])).toEqual([
      [0, {}], [5, {}], [0, { 2: 10_000_000 }],
    ])
    expect(body(fetchMock).exceptions[0]).toMatchObject({ raise_percent: 14, bonus_percent: 12, rsu_amounts: { 3: 60_000 } })
  })

  it('refuses a bonus or RSU without a raise', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.type(await screen.findByRole('textbox', { name: 'Type it' }), 'rating 7 gets 0% bonus 5')
    expect(screen.getByTestId('impact')).toHaveTextContent('A bonus or RSU needs a raise')
    expect(screen.getByRole('button', { name: '+ Add rule override' })).toBeDisabled()
  })

  it('refuses an exception that changes nothing', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.type(await screen.findByRole('textbox', { name: 'Type it' }), 'rating 7 gets 7%')
    expect(screen.getByTestId('impact')).toHaveTextContent('Same as now: nothing would change')
    expect(screen.getByRole('button', { name: '+ Add rule override' })).toBeDisabled()
  })

  it('flags an exception a later one fully replaces, and can reorder and remove them', async () => {
    const both = { ...lastYear, exceptions: [germanyNine, { ...germanyNine, raise_percent: 13 }] }
    fakeApi({ 15: page(draft, [batch(1, both)]) })
    renderWithProviders(<RaiseRulesPage />)

    const [first] = await screen.findAllByTestId('exception')
    expect(first).toHaveTextContent('Fully replaced by #2: remove it?')

    await userEvent.click(screen.getByRole('button', { name: 'Move #2 up' }))
    expect(screen.getAllByTestId('exception')[0]).toHaveTextContent('gets 13%')
    expect(screen.getByTestId('pending')).toHaveTextContent('Not applied yet · changes the rules for 52 people')

    await userEvent.click(screen.getByRole('button', { name: 'Remove #1' }))
    expect(screen.getAllByTestId('exception')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Discard changes' })).toBeInTheDocument()
  })

  it('edits an exception in place', async () => {
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [germanyNine] })]) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const raise = screen.getByRole('textbox', { name: 'Raise' })
    expect(raise).toHaveValue('12%')
    await userEvent.clear(raise)
    await userEvent.type(raise, '11')
    await userEvent.click(screen.getByRole('button', { name: 'Save rule override #1' }))

    expect(screen.getByTestId('exception')).toHaveTextContent('gets 11%')
  })

  it('says who added each rule, marks new ones, and never shows tile counts', async () => {
    fakeApi({ 15: page(draft, [batch(1, { ...lastYear, exceptions: [germanyNine] })]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByText('Rules')).toBeInTheDocument()
    expect(screen.getByTestId('exception')).toHaveTextContent(/Added by Arjun Rao · 20 Dec 2026\s*· 52 people rated/)
    expect(screen.getByText('Meera Iyer', { selector: 'b' })).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: 'Type it' }), 'rating 9 in India gets 12% +5')
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    expect(screen.getAllByTestId('exception')[1]).toHaveTextContent('Not applied yet')
    expect(document.body).not.toHaveTextContent(/\btiles?\b|288|Rules changed/)
  })

  it('notes who is left out of the round', async () => {
    fakeApi({ 15: page(draft, [batch(1, lastYear)]) })
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByTestId('left-out')).toHaveTextContent(
      'People on notice, and people who joined less than 6 months before the raise on 1 Apr 2027 (joined after 1 Oct 2026), get no raise in FY 2026–27',
    )
  })

  it('shows the server’s problems by default rating', async () => {
    fakeApi(
      { 15: page(draft, [batch(1, lastYear)]) },
      { status: 422, body: { errors: ['x'], field_errors: { base: [], default: { 9: ['Raise percent can have at most 2 decimals'] }, exceptions: {} } } },
    )
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.type(await screen.findByRole('textbox', { name: 'Type it' }), 'rating 9 in India gets 12% +5')
    await userEvent.click(screen.getByRole('button', { name: '+ Add rule override' }))
    await userEvent.click(screen.getByRole('button', { name: 'Apply rules' }))

    expect(await within(screen.getByTestId('default-9')).findByText('Raise percent can have at most 2 decimals')).toBeInTheDocument()
  })

  it('looks back at a raised cycle: its rules read only, and its history', async () => {
    fakeApi({ 15: page(draft), 14: page(raised, [batch(7, { ...lastYear, exceptions: [germanyNine] }, { created_at: '2026-03-17T10:00:00Z' })]) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('combobox', { name: 'Review cycle' }))
    await userEvent.click(screen.getByRole('option', { name: 'FY 2025–26 · Published' }))

    expect(await screen.findByText('FY 2025–26 is published')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Rating 9 raise' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Apply rules' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.getByTestId('default-9')).toHaveTextContent('14% +5% if promoted')

    const history = screen.getByRole('table', { name: 'Rule sets applied' })
    expect(history).toHaveTextContent('#7Meera Iyer17 Mar 2026Default + 1 rule overrideIn force')
    expect(within(history).getByText('Germany').closest('[data-kind]')).toHaveAttribute('data-kind', 'country')
  })
})
