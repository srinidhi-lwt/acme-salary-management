import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RaiseRule, RaiseRulesPage as Page, ReviewCycleSummary } from '../../api/raiseRules'
import { renderWithProviders } from '../../test/render'
import { RaiseRulesPage } from './RaiseRulesPage'

const draft: ReviewCycleSummary = {
  id: 15, name: 'FY 2026–27', starts_on: '2026-04-01', ends_on: '2027-03-31', raise_effective_on: '2027-04-01',
  status: 'draft', reviews: 7847, rules: 1,
}
const raised: ReviewCycleSummary = {
  ...draft, id: 14, name: 'FY 2025–26', starts_on: '2025-04-01', ends_on: '2026-03-31', raise_effective_on: '2026-04-01',
  status: 'raised', rules: 0,
}

const rule = (over: Partial<RaiseRule> = {}): RaiseRule => ({
  id: 1, country_id: 2, department_id: 1, rating_level_id: 5, raise_percent: 14, promotion_extra_percent: 5,
  created_by: 'Meera Iyer', created_at: '2026-12-23T10:00:00Z', current: true, ...over,
})

const page = (cycle: ReviewCycleSummary, rules: RaiseRule[] = []): Page => ({
  review_cycle: cycle,
  rating_levels: [
    { id: 1, score: 5, out_of: 10, label: 'Did not meet expectations', promotion_allowed: false },
    { id: 3, score: 7, out_of: 10, label: 'Met some expectations', promotion_allowed: false },
    { id: 5, score: 9, out_of: 10, label: 'Beyond expectations', promotion_allowed: true },
  ],
  countries: [
    { id: 1, name: 'Canada', code: 'CA', currency: 'CAD' },
    { id: 2, name: 'India', code: 'IN', currency: 'INR' },
  ],
  departments: [{ id: 1, name: 'Engineering' }, { id: 2, name: 'Sales' }],
  rules: rules.filter((r) => r.current),
  changes: rules,
  rated: [
    { country_id: 2, department_id: 1, rating_level_id: 5, people: 412 },
    { country_id: 1, department_id: 1, rating_level_id: 5, people: 40 },
  ],
})

function fakeApi(pages: Record<number, Page>, reply = { status: 201, body: { rule: rule({ raise_percent: 15 }), replaced: null } as unknown }) {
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

afterEach(() => vi.unstubAllGlobals())

describe('Raise rules page', () => {
  it('opens on the draft cycle and the country with the most people rated, showing rules in the grid', async () => {
    fakeApi({ 15: page(draft, [rule()]) })
    renderWithProviders(<RaiseRulesPage />)

    const cell = await screen.findByRole('button', { name: 'Engineering, rating 9: 14%' })
    expect(cell).toHaveTextContent('14%+5% if promoted412 people')
    expect(screen.getByRole('button', { name: 'Sales, rating 9: no rule' })).toHaveTextContent(/^\+ Add$/)
    expect(screen.getByRole('radio', { name: 'India' })).toBeChecked()
    expect(screen.getByTestId('coverage')).toHaveTextContent('1 of 6 rules set for India')
    expect(within(screen.getByRole('table', { name: 'Rules applied' })).getByText('In force')).toBeInTheDocument()
  })

  it('applies a rule from a grid cell: country, department and rating picked, then one POST, nothing else', async () => {
    const fetchMock = fakeApi({ 15: page(draft) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Engineering, rating 9: no rule' }))
    const form = screen.getByRole('dialog', { name: /Add a raise rule/ })
    expect(within(form).getByRole('combobox', { name: 'Rating' })).toHaveValue('9 · Beyond expectations')

    await userEvent.type(within(form).getByRole('textbox', { name: 'Raise' }), '15')
    await userEvent.type(within(form).getByRole('textbox', { name: 'Promotion adds' }), '5')
    await userEvent.click(within(form).getByRole('button', { name: 'Apply' }))

    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    const [post] = posted(fetchMock)
    expect(post[0]).toBe('/api/review_cycles/15/raise_rules')
    expect(JSON.parse(String(post[1]!.body))).toEqual({
      country_id: 2, department_id: 1, rating_level_id: 5, raise_percent: 15, promotion_extra_percent: 5,
    })
    expect(await screen.findByText('Rule applied')).toBeInTheDocument()
  })

  it('offers no promotion below a rating of 8, and sends none', async () => {
    const fetchMock = fakeApi({ 15: page(draft) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Sales, rating 7: no rule' }))
    const form = screen.getByRole('dialog', { name: /Add a raise rule/ })
    expect(within(form).queryByRole('textbox', { name: 'Promotion adds' })).not.toBeInTheDocument()
    expect(within(form).getByTestId('no-promotion')).toHaveTextContent('No promotion with a rating of 7')

    await userEvent.type(within(form).getByRole('textbox', { name: 'Raise' }), '7')
    await userEvent.click(within(form).getByRole('button', { name: 'Apply' }))

    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(JSON.parse(String(posted(fetchMock)[0][1]!.body))).toMatchObject({ rating_level_id: 3, promotion_extra_percent: null })
  })

  it('warns when a rule replaces the one in force, and checks the form before sending', async () => {
    const fetchMock = fakeApi({ 15: page(draft, [rule()]) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Engineering, rating 9: 14%' }))
    const form = screen.getByRole('dialog', { name: /Add a raise rule/ })
    expect(within(form).getByTestId('replaces')).toHaveTextContent('14%, +5% if promoted · applied by Meera Iyer on 23 Dec 2026')

    await userEvent.click(within(form).getByRole('button', { name: 'Apply' }))
    expect(within(form).getByText('Enter the raise')).toBeInTheDocument()
    expect(within(form).getByText('Enter what a promotion adds')).toBeInTheDocument()
    expect(posted(fetchMock)).toHaveLength(0)
  })

  it('shows what the server refused, under the field', async () => {
    fakeApi({ 15: page(draft) }, {
      status: 422,
      body: { errors: ['Raise percent can have at most 2 decimals'], field_errors: { raise_percent: ['Raise percent can have at most 2 decimals'] } },
    })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Sales, rating 7: no rule' }))
    const form = screen.getByRole('dialog', { name: /Add a raise rule/ })
    await userEvent.type(within(form).getByRole('textbox', { name: 'Raise' }), '7')
    await userEvent.click(within(form).getByRole('button', { name: 'Apply' }))

    expect(await within(form).findByText('Raise percent can have at most 2 decimals')).toBeInTheDocument()
  })

  it('says so when no review cycles are loaded, instead of loading forever', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ review_cycles: [] })))
    renderWithProviders(<RaiseRulesPage />)

    expect(await screen.findByText('No review cycles yet')).toBeInTheDocument()
  })

  it('keeps a raised cycle read only', async () => {
    fakeApi({ 15: page(draft), 14: page(raised) })
    renderWithProviders(<RaiseRulesPage />)

    await userEvent.click(await screen.findByRole('combobox', { name: 'Review cycle' }))
    await userEvent.click(await screen.findByRole('option', { name: 'FY 2025–26 · Raised' }))

    expect(await screen.findByText('FY 2025–26 is raised')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add rule' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Engineering, rating 9/ })).not.toBeInTheDocument()
    expect(screen.getByText('No rules applied in FY 2025–26 yet.')).toBeInTheDocument()
  })
})
