import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PeopleStats } from '../../api/employees'
import { renderWithProviders } from '../../test/render'
import { OverviewPage } from './OverviewPage'

const stats: PeopleStats = {
  people: 8899,
  on_notice: 4,
  by_employment_type: { full_time: 7847, contractor: 1052 },
  joined_last_year: 1607,
  left_last_year: 458,
  by_country: [
    { code: 'IN', name: 'India', currency: 'INR', people: 3638, total_salary: 5_090_118_262, median_salary: 1_170_000,
      average_salary: 1402870, lowest_salary: 530000, highest_salary: 8056514.51 },
  ],
  by_department: [{ id: 1, name: 'Engineering', people: 3532 }, { id: 4, name: 'Sales', people: 1345 }],
}

afterEach(() => vi.unstubAllGlobals())

describe('OverviewPage', () => {
  it('shows the company’s figures for active people, from one request', async () => {
    const fetchMock = vi.fn(async (_url: string) => Response.json(stats))
    vi.stubGlobal('fetch', fetchMock)
    renderWithProviders(<OverviewPage />)

    expect(await screen.findByTestId('stat-Active employees')).toHaveTextContent('Active employees8,8994 on notice')
    expect(screen.getByTestId('stat-Full-time · Contractors')).toHaveTextContent('7,847 · 1,05288% full-time')
    expect(screen.getByTestId('stat-Left · last 12 months')).toHaveTextContent(/from Joining & Leaving$/)
    expect(screen.queryByText(/opens everyone/)).not.toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Pay by country' })).getAllByRole('row')[1]).toHaveTextContent(
      // Whole amounts, however exact the pay is.
      'India3,638₹509 crore₹11,70,000₹14,02,870₹5,30,000₹80,56,515',
    )
    expect(screen.getByRole('list', { name: 'Active employees by department' })).toHaveTextContent('Engineering3,532Sales1,345')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/employees/stats?status=active')
  })

  it('opens the people list with the matching filter from each figure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(stats)))
    renderWithProviders(<OverviewPage />)

    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href')
    expect(await screen.findByRole('link', { name: '8,899' })).toHaveAttribute('href', '/')
    expect(href('4 on notice')).toBe('/?status=on_notice')
    expect(href('7,847')).toBe('/?type=full_time')
    expect(href('· 1,052')).toBe('/?type=contractor')
    expect(href('1,607')).toBe('/?tenure=under_1')
    expect(href('458')).toBe('/?status=left')
    expect(href('India')).toBe('/?country=IN')
    expect(href('Sales')).toBe('/?department=4')
  })
})
