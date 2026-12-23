import { screen, within } from '@testing-library/react'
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
    rated: 7847, in_round: 7617, promoted: 931, left_out: { on_notice: 4, too_new: 226 }, contractors: 1052,
    joined_before: '2026-10-01', notice_days: 60,
    by_country: [{ country_id: 2, people: 7617, by_score: { 5: 17, 9: 7600 } }],
    by_department: [{ department_id: 1, people: 7617 }],
  },
  rules: null,
  rating_levels: [{ id: 1, score: 5, label: 'Did not meet expectations' }, { id: 5, score: 9, label: 'Beyond expectations' }],
  countries: [{ id: 1, name: 'Canada' }, { id: 2, name: 'India' }],
  departments: [{ id: 1, name: 'Engineering' }, { id: 2, name: 'Sales' }],
}

function fakeApi() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    Response.json(url === '/api/review_cycles' ? { review_cycles: [cycle, { ...cycle, id: 14, name: 'FY 2025–26', status: 'raised', batches: 1 }] } : page),
  ))
}

afterEach(() => vi.unstubAllGlobals())

describe('Raise rounds', () => {
  it('lists each round with the people in it, linking to its page', async () => {
    fakeApi()
    renderWithProviders(<RoundsPage />)

    const table = await screen.findByRole('table', { name: 'Raise rounds' })
    const [, first, second] = within(table).getAllByRole('row')
    expect(first).toHaveTextContent('FY 2026–27')
    expect(first).toHaveTextContent('Draft7,8477,617Not set yet')
    expect(second).toHaveTextContent('Raised7,8477,617✓ Set')
    expect(within(first).getByRole('link', { name: 'FY 2026–27' })).toHaveAttribute('href', '/rounds/15')
  })

  it('shows who the round applies to, who is left out and why, and where they are', async () => {
    fakeApi()
    renderWithProviders(<RoundPage id={15} />)

    expect(await screen.findByTestId('stat-In this round')).toHaveTextContent('In this round7,617of 7,847 rated')
    expect(screen.getByTestId('stat-Left out')).toHaveTextContent('230')
    expect(screen.getByTestId('stat-Contractors')).toHaveTextContent('1,052')
    const leftOut = screen.getByRole('table', { name: 'Left out' })
    expect(leftOut).toHaveTextContent('On notice: leaving before 60 days after the raise date4')
    expect(leftOut).toHaveTextContent('Joined less than 6 months before the raise: after 1 Oct 2026226')

    const byCountry = screen.getByRole('table', { name: 'In the round by country and rating' })
    expect(within(byCountry).getAllByRole('row')[2]).toHaveTextContent('India177,6007,617')
    expect(within(byCountry).getAllByRole('row')[1]).toHaveTextContent('Canada000')
    expect(screen.getByText('No raise rules set for FY 2026–27 yet.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Set raise rules' }))
    expect(window.location.pathname + window.location.search).toBe('/raise-rules?cycle=15')
  })
})
