import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReviewCycleSummary } from '../../api/raiseRules'
import type { RoundPage as Page } from '../../api/rounds'
import { renderWithProviders } from '../../test/render'
import { RoundPage } from './RoundPage'
import { RoundsPage } from './RoundsPage'

const cycle: ReviewCycleSummary = {
  id: 15, name: 'FY 2026–27', starts_on: '2026-04-01', ends_on: '2027-03-31', raise_effective_on: '2027-04-01',
  status: 'draft', reviews: 7847, in_round: 7617, batches: 0,
}

const page: Page = {
  review_cycle: cycle,
  round: {
    rated: 7847, in_round: 7617, not_rated: 12, promoted: 931, left_out: { on_notice: 4, too_new: 226 }, contractors: 1052,
    joined_before: '2026-10-01', notice_days: 60,
    by_country: [{ country_id: 2, people: 7617, by_score: { 6: 17, 9: 7600 } }],
    by_department: [{ department_id: 1, people: 7617, by_score: { 6: 17, 9: 7600 } }],
  },
  rules: null,
  rating_levels: [{ id: 1, score: 6, label: 'Below expectations' }, { id: 5, score: 9, label: 'Beyond expectations' }],
  countries: [{ id: 1, name: 'Canada' }, { id: 2, name: 'India' }],
  departments: [{ id: 1, name: 'Engineering' }, { id: 2, name: 'Sales' }],
}

function fakeApi() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    Response.json(
      url === '/api/review_cycles'
        ? { years_to_create: [2027], review_cycles: [cycle, { ...cycle, id: 14, name: 'FY 2025–26', status: 'raised', batches: 1 }] }
        : page,
    ),
  ))
}

afterEach(() => vi.unstubAllGlobals())

describe('Appraisal cycles', () => {
  it('lists each cycle with the people in it, linking to its page', async () => {
    fakeApi()
    renderWithProviders(<RoundsPage />)

    const table = await screen.findByRole('table', { name: 'Appraisal cycles' })
    const [, first, second] = within(table).getAllByRole('row')
    expect(first).toHaveTextContent('FY 2026–27')
    expect(first).toHaveTextContent('Draft7,8477,617Set rulesReview')
    expect(second).toHaveTextContent('Published7,8477,617See rulesPay changes')
    expect(within(first).getByRole('link', { name: 'FY 2026–27' })).toHaveAttribute('href', '/cycles/15')
  })

  it('starts from nothing: creates a draft cycle for a year, with its ratings', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST')
        return Response.json({ review_cycle: { ...cycle, id: 21 }, ratings: { loaded: 17, skipped: 0 } }, { status: 201 })
      if (url === '/api/review_cycles') return Response.json({ years_to_create: [2026, 2027], review_cycles: [] })
      return Response.json(page)
    })
    vi.stubGlobal('fetch', fetchMock)
    window.history.pushState(null, '', '/cycles')
    renderWithProviders(<RoundsPage />)

    expect(await screen.findByTestId('no-cycles')).toHaveTextContent('No appraisal cycles yet')
    await userEvent.click(screen.getByRole('button', { name: 'Create new appraisal cycle' }))
    expect(screen.getByTestId('new-cycle-dates')).toHaveTextContent('Ratings 1 Apr 2026 – 31 Mar 2027 · raise from 1 Apr 2027')
    await userEvent.click(screen.getByRole('combobox', { name: 'Financial year' }))
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['FY 2026–27', 'FY 2027–28'])
    await userEvent.click(screen.getByRole('option', { name: 'FY 2026–27' }))
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(post[0]).toBe('/api/review_cycles')
    expect(JSON.parse(String(post[1]!.body))).toEqual({ start_year: 2026 })
    await waitFor(() => expect(window.location.pathname).toBe('/cycles/21'))
  })

  it('takes each cycle to its rules and its pay changes; a draft needs rules before its review', async () => {
    const withRules = { ...cycle, id: 16, name: 'FY 2027–28', batches: 1 }
    const published = { ...cycle, id: 14, name: 'FY 2025–26', status: 'raised', batches: 1 }
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ years_to_create: [], review_cycles: [withRules, cycle, published] })))
    window.history.pushState(null, '', '/cycles')
    renderWithProviders(<RoundsPage />)
    const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))
    const address = () => window.location.pathname + window.location.search

    expect(await screen.findByRole('button', { name: 'Review, FY 2026–27' })).toBeDisabled()
    await press('Set rules, FY 2026–27')
    expect(address()).toBe('/appraisal-rules?cycle=15')
    await press('Review, FY 2027–28')
    expect(address()).toBe('/cycles/16/review')
    await press('See rules, FY 2025–26')
    expect(address()).toBe('/appraisal-rules?cycle=14')
    await press('Pay changes, FY 2025–26')
    expect(address()).toBe('/cycles/14/review')
  })

  it('opens a cycle from anywhere on its row', async () => {
    fakeApi()
    window.history.pushState(null, '', '/cycles')
    renderWithProviders(<RoundsPage />)

    const table = await screen.findByRole('table', { name: 'Appraisal cycles' })
    const second = within(table).getAllByRole('row')[2]
    await userEvent.click(within(second).getByText('1 Apr 2026 – 31 Mar 2027'))
    expect(window.location.pathname).toBe('/cycles/14')
  })

  it('shows who the cycle applies to, who is left out and why, and where they are', async () => {
    fakeApi()
    renderWithProviders(<RoundPage id={15} />)

    expect(await screen.findByTestId('stat-In this cycle')).toHaveTextContent('In this cycle7,617of 7,847 rated · 12 not rated, counted as 6')
    expect(screen.getByTestId('stat-Left out')).toHaveTextContent('230')
    expect(screen.getByTestId('stat-Contractors')).toHaveTextContent('1,052')
    // The notes live on the Appraisal rules page, not here.
    expect(screen.queryByText('Read before you set rules')).not.toBeInTheDocument()
    expect(screen.queryByText('Left out, and why')).not.toBeInTheDocument()

    // One table: by country first, then a switch to departments, with their ratings.
    const inCycle = screen.getByRole('table', { name: 'In the cycle by rating' })
    expect(within(inCycle).getAllByRole('row')[2]).toHaveTextContent('India177,6007,617')
    expect(within(inCycle).getAllByRole('row')[1]).toHaveTextContent('Canada000')
    await userEvent.click(screen.getByText('By department'))
    const rows = within(inCycle).getAllByRole('row')
    expect(rows[0]).toHaveTextContent('DepartmentRated 6Rated 9Employees')
    expect(rows[1]).toHaveTextContent('Engineering177,6007,617')
    expect(rows[2]).toHaveTextContent('Sales000')
    expect(rows[3]).toHaveTextContent('All departments177,6007,617')
    expect(screen.queryByText('In the cycle, by department')).not.toBeInTheDocument()
    expect(screen.getByText('No appraisal rules set for FY 2026–27 yet.')).toBeInTheDocument()

    // Review sits beside Set appraisal rules, waiting for rules; no Publish panel.
    const publish = screen.getByRole('button', { name: 'Review' })
    expect(publish).toBeDisabled()
    expect(publish.parentElement).toContainElement(screen.getByRole('button', { name: 'Set appraisal rules' }))
    expect(screen.queryByText('Publish FY 2026–27')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Set appraisal rules' }))
    expect(window.location.pathname + window.location.search).toBe('/appraisal-rules?cycle=15')
  })
})

describe('Review and pay changes buttons', () => {
  it('opens the review page from Review once rules are applied', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ...page, rules: { applied_by: 'Meera Iyer', applied_at: '2026-12-23T10:00:00Z' } })))
    renderWithProviders(<RoundPage id={15} />)

    // When the rules were applied, in India time: 10:00 UTC is 15:30 IST.
    expect(await screen.findByText(/last applied 23 Dec 2026, 15:30 IST/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    expect(window.location.pathname).toBe('/cycles/15/review')
  })

  it('says Pay changes for a published cycle, opening the same page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      ...page,
      review_cycle: { ...page.review_cycle, status: 'raised' },
      rules: { applied_by: 'Meera Iyer', applied_at: '2026-12-23T10:00:00Z' },
    })))
    renderWithProviders(<RoundPage id={15} />)

    const open = await screen.findByRole('button', { name: 'Pay changes' })
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument()
    expect(open.parentElement).toContainElement(screen.getByRole('button', { name: 'See its appraisal rules' }))
    await userEvent.click(open)
    expect(window.location.pathname).toBe('/cycles/15/review')
  })
})
