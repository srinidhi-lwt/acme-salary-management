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
    by_country: [{ country_id: 2, people: 7617, by_score: { 5: 17, 9: 7600 } }],
    by_department: [{ department_id: 1, people: 7617, by_score: { 5: 17, 9: 7600 } }],
  },
  rules: null,
  rating_levels: [{ id: 1, score: 5, label: 'Did not meet expectations' }, { id: 5, score: 9, label: 'Beyond expectations' }],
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
    expect(first).toHaveTextContent('Draft7,8477,617Not set yet')
    expect(second).toHaveTextContent('Published7,8477,617✓ Set')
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

  it('opens a cycle from anywhere on its row', async () => {
    fakeApi()
    window.history.pushState(null, '', '/cycles')
    renderWithProviders(<RoundsPage />)

    const table = await screen.findByRole('table', { name: 'Appraisal cycles' })
    const second = within(table).getAllByRole('row')[2]
    await userEvent.click(within(second).getByText('Published'))
    expect(window.location.pathname).toBe('/cycles/14')
  })

  it('shows who the cycle applies to, who is left out and why, and where they are', async () => {
    fakeApi()
    renderWithProviders(<RoundPage id={15} />)

    expect(await screen.findByTestId('stat-In this cycle')).toHaveTextContent('In this cycle7,617of 7,847 rated · 12 not rated, counted as 6')
    expect(screen.getByTestId('not-rated')).toHaveTextContent('People not rated by their manager are counted as rated 6.')
    expect(screen.getByTestId('stat-Left out')).toHaveTextContent('230')
    expect(screen.getByTestId('stat-Contractors')).toHaveTextContent('1,052')
    // One panel at the top says it all, in order.
    const notes = screen.getByRole('list', { name: 'Read before you set rules' })
    expect(within(notes).getAllByRole('listitem').map((r) => r.textContent)).toEqual([
      'Ratings are for 1 Apr 2026 – 31 Mar 2027, and the raise applies from 1 Apr 2027.',
      'People not rated by their manager are counted as rated 6.',
      'People leaving within 60 days after the raise date get no raise.',
      'People who joined after 1 Oct 2026, less than 6 months before the raise, get no raise.',
      'Set and apply the appraisal rules, then publish the cycle.',
    ])
    expect(screen.queryByText('Left out, and why')).not.toBeInTheDocument()

    // One table: by country first, then a switch to departments, with their ratings.
    const inCycle = screen.getByRole('table', { name: 'In the cycle by rating' })
    expect(within(inCycle).getAllByRole('row')[2]).toHaveTextContent('India177,6007,617')
    expect(within(inCycle).getAllByRole('row')[1]).toHaveTextContent('Canada000')
    await userEvent.click(screen.getByText('By department'))
    const rows = within(inCycle).getAllByRole('row')
    expect(rows[0]).toHaveTextContent('DepartmentRated 5Rated 9People')
    expect(rows[1]).toHaveTextContent('Engineering177,6007,617')
    expect(rows[2]).toHaveTextContent('Sales000')
    expect(rows[3]).toHaveTextContent('All departments177,6007,617')
    expect(screen.queryByText('In the cycle, by department')).not.toBeInTheDocument()
    expect(screen.getByText('No appraisal rules set for FY 2026–27 yet.')).toBeInTheDocument()

    // Publish sits beside Set appraisal rules, waiting for rules; no Publish panel.
    const publish = screen.getByRole('button', { name: 'Publish cycle' })
    expect(publish).toBeDisabled()
    expect(publish.parentElement).toContainElement(screen.getByRole('button', { name: 'Set appraisal rules' }))
    expect(screen.getByTestId('publish-hint')).toHaveTextContent('Set and apply the appraisal rules, then publish the cycle.')
    expect(screen.queryByText('Publish FY 2026–27')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Set appraisal rules' }))
    expect(window.location.pathname + window.location.search).toBe('/appraisal-rules?cycle=15')
  })
})

describe('Publishing a cycle', () => {
  const preview = {
    problems: [], all_people: 2, people: 2, promotions: 1, not_rated: 1, unchanged: 1,
    countries: [{ id: 2, name: 'India', people: 2 }],
    departments: [{ id: 1, name: 'Engineering', people: 2 }],
    by_currency: [{ currency: 'INR', people: 2, salary_before: 2_000_000, salary_after: 2_215_000.5, bonus: 144_000 }],
    lines: [
      { employee_id: 1, full_name: 'Aarav Sharma', country: 'India', department: 'Engineering', score: 9, rated: true, promoted: true, half: false, percent: 19,
        job_title: 'Senior Software Engineer', currency: 'INR', salary_before: 1_200_000, salary_after: 1_428_000,
        bonus: 144_000 },
      { employee_id: 5, full_name: 'Arjun Das', country: 'India', department: 'Engineering', score: 6, rated: false, promoted: false, half: true, percent: 2.5,
        job_title: 'Software Engineer', currency: 'INR', salary_before: 800_000, salary_after: 787_000.5, bonus: null },
    ],
  }

  function fakePublishApi(publication: typeof preview | { problems: string[] } = preview) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/publication')) return Response.json({ ...preview, ...publication })
      if (url.endsWith('/publish') && init?.method === 'POST') return Response.json({ published: 2 }, { status: 201 })
      return Response.json({ ...page, rules: { applied_by: 'Meera Iyer', applied_at: '2026-12-23T10:00:00Z' } })
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('shows what it adds, with exact amounts, and publishes only on yes', async () => {
    const fetchMock = fakePublishApi()
    renderWithProviders(<RoundPage id={15} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Publish cycle' }))
    const lines = await screen.findByRole('table', { name: 'New pay lines' })
    expect(within(lines).getAllByRole('row')[1]).toHaveTextContent('Aarav Sharma')
    expect(within(lines).getAllByRole('row')[1]).toHaveTextContent('Promoted')
    expect(within(lines).getAllByRole('row')[2]).toHaveTextContent('Half: joined 6–12 months before')
    // No rating from the manager: counted as 6, said once on top and on the person.
    expect(screen.getByTestId('publish-not-rated')).toHaveTextContent('Not rated by the manager: counted as 6 · 1 person below')
    expect(within(lines).getAllByRole('row')[2]).toHaveTextContent('Not rated: counted as 6')
    expect(within(lines).getAllByRole('row')[1]).not.toHaveTextContent('Not rated')
    expect(within(lines).getAllByRole('row')[2]).toHaveTextContent('₹7,87,000.50')
    // Now, the raise, then the new pay, side by side.
    expect(within(lines).getAllByRole('row')[1]).toHaveTextContent('₹12,00,000+19%₹14,28,000')
    expect(within(lines).getAllByRole('row')[2]).toHaveTextContent('₹8,00,000+2.5%₹7,87,000.50')
    expect(screen.getByRole('table', { name: 'By currency' })).toHaveTextContent('₹22,15,000.50')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)

    await userEvent.click(screen.getByRole('button', { name: 'Yes, publish' }))
    expect(fetchMock.mock.calls.filter(([url, init]) => url === '/api/review_cycles/15/publish' && init?.method === 'POST')).toHaveLength(1)
  })

  it('filters everything from the top, by country and department, asking the server', async () => {
    const fetchMock = fakePublishApi()
    renderWithProviders(<RoundPage id={15} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Publish cycle' }))
    const country = await screen.findByRole('combobox', { name: 'Country' })
    const totals = screen.getByRole('table', { name: 'By currency' })
    expect(country.compareDocumentPosition(totals) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByTestId('showing')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox', { name: 'Country' }))
    await userEvent.click(await screen.findByRole('option', { name: 'India · 2' }))
    await userEvent.click(screen.getByRole('combobox', { name: 'Department' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Engineering · 2' }))

    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/review_cycles/15/publication?country_id=2&department_id=1'),
    )
    expect(within(screen.getByRole('table', { name: 'New pay lines' })).getAllByRole('row')[1]).toHaveTextContent('India · Engineering')
    expect(screen.getByTestId('showing')).toHaveTextContent('Showing 2 of 2 · publishing adds all 2')
  })

  it('says why it cannot publish, and keeps Yes off', async () => {
    fakePublishApi({ problems: ['Aarav Sharma already has pay from 1 Apr 2027, on or after the raise date'] })
    renderWithProviders(<RoundPage id={15} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Publish cycle' }))
    expect(await screen.findByTestId('problems')).toHaveTextContent('Aarav Sharma already has pay from 1 Apr 2027')
    expect(screen.getByRole('button', { name: 'Yes, publish' })).toBeDisabled()
  })
})
