import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { PayInsights } from '../../api/payInsights'
import { renderWithProviders } from '../../test/render'
import { PayInsightsPage } from './PayInsightsPage'

const india: PayInsights = {
  country: { code: 'IN', name: 'India', currency: 'INR' },
  totals: { people: 3640, total: 5_090_118_262, median: 1_170_000, average: 1_398_384, lowest: 530_000, highest: 8_056_514.51 },
  by_job: [
    { department_id: 1, id: 11, title: 'Software Engineer', people: 647, median: 890_000, average: 983_353, lowest: 710_000, highest: 2_581_259 },
    { department_id: 1, id: 12, title: 'Lead Engineer', people: 247, median: 1_780_000, average: 2_101_372, lowest: 1_253_436, highest: 5_090_431 },
    { department_id: 4, id: 41, title: 'Sales Executive', people: 229, median: 799_153, average: 872_441, lowest: 600_000, highest: 2_083_388 },
  ],
  by_department: [
    { id: 1, name: 'Engineering', people: 1471, total: 2_263_646_924, median: 1_256_394 },
    { id: 4, name: 'Sales', people: 551, total: 725_626_007, median: 1_113_000 },
  ],
  by_years: [
    { years: 'Under 1', people: 664, median: 830_000 },
    { years: '10 or more', people: 0, median: null },
  ],
  growth: [
    { on: '2025-12-25', people: 3095, total: 4_208_770_708 },
    { on: '2026-12-25', people: 3640, total: 5_090_118_262 },
  ],
}
const empty = { ...india, country: { code: 'SG', name: 'Singapore', currency: 'SGD' }, by_job: [], by_department: [],
  totals: { people: 0, total: null, median: null, average: null, lowest: null, highest: null } }

function fakeApi() {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.startsWith('/api/filter_options')) {
      return Response.json({ countries: [{ code: 'IN', name: 'India', currency: 'INR' }, { code: 'SG', name: 'Singapore', currency: 'SGD' }], departments: [] })
    }
    return Response.json(url.includes('country=SG') ? empty : india)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const bars = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('listitem').map((row) => row.textContent)

beforeEach(() => window.history.replaceState(null, '', '/pay-insights'))
afterEach(() => vi.unstubAllGlobals())

describe('Pay insights page', () => {
  it('opens on India: total, middle and average pay', async () => {
    fakeApi()
    renderWithProviders(<PayInsightsPage />)

    expect(await screen.findByTestId('figure-Total pay a year')).toHaveTextContent('₹509 crore3,640 people')
    expect(screen.getByTestId('figure-Middle pay')).toHaveTextContent('₹11.7 lakhhalf earn less, half more')
    expect(screen.getByTestId('figure-Average pay')).toHaveTextContent('₹14 lakh')
    expect(screen.getByTestId('figure-Lowest to highest')).toHaveTextContent('₹5.3 lakh to ₹80.6 lakh')
  })

  it('shows pay by job for the biggest team, then for the team picked', async () => {
    fakeApi()
    renderWithProviders(<PayInsightsPage />)

    await screen.findByRole('heading', { name: 'Pay by job · Engineering' })
    expect(bars('Middle pay by job in Engineering')).toEqual([
      'Software Engineer 647 people₹8.9 lakhavg ₹9.8 lakh', 'Lead Engineer 247 people₹17.8 lakhavg ₹21 lakh',
    ])
    await userEvent.click(screen.getByRole('button', { name: 'Sales' }))
    expect(bars('Middle pay by job in Sales')).toEqual(['Sales Executive 229 people₹8 lakhavg ₹8.7 lakh'])
  })

  it('shows where the money goes, pay by years here, and growth', async () => {
    fakeApi()
    renderWithProviders(<PayInsightsPage />)

    await screen.findByText('Where the money goes')
    expect(bars('Total pay by team')).toEqual(['Engineering 1,471 people₹226 crore', 'Sales 551 people₹72.6 crore'])
    expect(bars('Middle pay by years here')).toEqual(['Under 1 664 people₹8.3 lakh', '10 or more 0 people—'])
    expect(bars('Total yearly pay by year')).toEqual(['₹421 crore20253,095 people', '₹509 crore20263,640 people'])
    expect(screen.getByText('Total yearly pay on 25 Dec each year, with the number of people')).toBeInTheDocument()
  })

  it('keeps the country in the address, and downloads that country', async () => {
    fakeApi()
    renderWithProviders(<PayInsightsPage />)

    expect(await screen.findByRole('link', { name: 'Download to Excel' })).toHaveAttribute('href', '/api/pay_insights/export?country=IN')
    await userEvent.click(await screen.findByRole('button', { name: 'Singapore' }))
    expect(await screen.findByText('No one works in Singapore today.')).toBeInTheDocument()
    expect(window.location.search).toBe('?country=SG')
    expect(screen.getByRole('button', { name: 'Download to Excel' })).toBeDisabled()
  })

  it('opens on the country in the address', async () => {
    window.history.replaceState(null, '', '/pay-insights?country=SG')
    const fetchMock = fakeApi()
    renderWithProviders(<PayInsightsPage />)

    expect(await screen.findByText('No one works in Singapore today.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/pay_insights?country=SG')
  })
})
