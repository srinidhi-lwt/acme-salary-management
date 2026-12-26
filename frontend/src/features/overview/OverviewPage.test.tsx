import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActiveMonth, Overview } from '../../api/overview'
import type { PayInsights } from '../../api/payInsights'
import { renderWithProviders } from '../../test/render'
import { ActiveEmployees } from './ActiveEmployees'
import { OverviewPage } from './OverviewPage'

const months: ActiveMonth[] = [
  { on: '2025-12-31', active: 7724, joined: null, left: null },
  { on: '2026-09-30', active: 7851, joined: 160, left: 33 },
  { on: '2026-12-26', active: 8929, joined: 1111, left: 33 },
]
const overview: Overview = {
  months,
  countries: [
    { code: 'IN', name: 'India', currency: 'INR', employees: 3636, average: 1_398_346, total: 5_084_386_629.79, variable_pay: 93_500_000, rsus_held: 95_588_589.88 },
    { code: 'US', name: 'United States', currency: 'USD', employees: 2056, average: 168_758, total: 346_966_017.51, variable_pay: 0, rsus_held: 6_209_752.37 },
    { code: 'CA', name: 'Canada', currency: 'CAD', employees: 648, average: 119_771, total: 77_611_763.75, variable_pay: 280_000, rsus_held: 1_321_957.52 },
  ],
  variable_pay_year: 2026,
}
const india: PayInsights = {
  country: { code: 'IN', name: 'India', currency: 'INR' },
  totals: { employees: 3636, lowest: 530_000, highest: 8_056_514.51 },
  by_job: [
    { department_id: 1, id: 11, title: 'Software Engineer', employees: 645, average: 983_353, lowest: 710_000, highest: 2_581_259 },
    { department_id: 1, id: 12, title: 'Engineering Director', employees: 1, average: 4_613_470, lowest: 4_613_470, highest: 4_613_470 },
    { department_id: 4, id: 41, title: 'Sales Executive', employees: 229, average: 872_441, lowest: 600_000, highest: 2_083_388 },
  ],
  by_department: [
    { id: 1, name: 'Engineering', employees: 1468, average: 1_538_723, total: 2_258_845_000 },
    { id: 4, name: 'Sales', employees: 550, average: 1_317_629, total: 724_695_950 },
  ],
  by_years: [
    { years: 'Under 1', employees: 661, average: 934_902 },
    { years: '10 or more', employees: 0, average: null },
  ],
}
const unitedStates: PayInsights = {
  ...india,
  country: { code: 'US', name: 'United States', currency: 'USD' },
  totals: { employees: 2056, lowest: 63_000, highest: 940_351.9 },
  by_department: [{ id: 4, name: 'Sales', employees: 323, average: 158_717, total: 51_265_591 }],
  by_job: [{ department_id: 4, id: 41, title: 'Sales Executive', employees: 131, average: 104_000, lowest: 63_000, highest: 210_000 }],
}

function fakeApi(over: Partial<Overview> = {}) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/overview') return Response.json({ ...overview, ...over })
    return Response.json(url.includes('country=US') ? unitedStates : india)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const rows = (table: string) => within(screen.getByRole('table', { name: table })).getAllByRole('row').map((row) => row.textContent)
const bars = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('listitem').map((row) => row.textContent)

beforeEach(() => window.history.replaceState(null, '', '/overview'))
afterEach(() => vi.unstubAllGlobals())

describe('OverviewPage', () => {
  it('opens on active employees, month by month', async () => {
    fakeApi()
    renderWithProviders(<OverviewPage />)

    expect(await screen.findByTestId('active-now')).toHaveTextContent('8,929')
    expect(screen.getByTestId('active-change')).toHaveTextContent('Up 1,205 (16%) since Dec 2025')
    expect(bars('Active employees by month')).toEqual(['7,724Dec2025', '7,851Sep+160−33', '8,929Now+1,111−33'])
  })

  it('shows each country in its own currency, and a dash where nothing was given', async () => {
    fakeApi()
    renderWithProviders(<OverviewPage />)

    await screen.findByRole('table', { name: 'Pay by country' })
    expect(rows('Pay by country')).toEqual([
      'CountryEmployeesAverage payTotal salaries per yearTotal variable pay 2026Total RSUs held',
      'India3,636₹13,98,346₹508 crore₹9.4 crore₹9.6 crore',
      'United States2,056$168,758$347M—$6.21M',
      'Canada648C$119,771C$77.6MC$280KC$1.32M',
    ])
  })

  it('shows average pay by role and by years here for the country', async () => {
    fakeApi()
    renderWithProviders(<OverviewPage />)

    expect(await screen.findByRole('heading', { name: 'Average pay per year by job role · Engineering, India' })).toBeInTheDocument()
    expect(bars('Average pay per year by job role')).toEqual(['Software Engineer 645 employees₹9.8 lakh', 'Engineering Director 1 employee₹46.1 lakh'])
    expect(bars('Average pay per year by time at ACME')).toEqual(['Under 1 year 661 employees₹9.3 lakh', '10 or more years 0 employees—'])
  })

  it('switches to departments, and a department shows its jobs', async () => {
    fakeApi()
    renderWithProviders(<OverviewPage />)

    await userEvent.click(await screen.findByRole('radio', { name: 'By department' }))
    expect(screen.getByRole('heading', { name: 'Pay by department · India' })).toBeInTheDocument()
    expect(await screen.findByText('3,636 employees · lowest pay ₹5.3 lakh · highest ₹80.6 lakh')).toBeInTheDocument()
    expect(rows('Pay by department').slice(1)).toEqual(['Engineering1,468₹15,38,723₹226 crore', 'Sales550₹13,17,629₹72.5 crore'])
    expect(screen.queryByRole('table', { name: 'Pay by country' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Sales' }))
    expect(screen.getByRole('button', { name: 'Sales' })).toHaveAttribute('aria-pressed', 'true')
    expect(bars('Average pay per year by job role')).toEqual(['Sales Executive 229 employees₹8.7 lakh'])
  })

  it('opens a country’s departments when it is clicked, and keeps that in the address', async () => {
    fakeApi()
    renderWithProviders(<OverviewPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'United States' }))
    expect(await screen.findByText('2,056 employees · lowest pay $63K · highest $940K')).toBeInTheDocument()
    expect(rows('Pay by department').slice(1)).toEqual(['Sales323$158,717$51.3M'])
    expect(window.location.search).toBe('?country=US&by=department')

    await userEvent.click(within(screen.getByRole('group', { name: 'Country' })).getByRole('button', { name: 'India' }))
    expect(await screen.findByRole('heading', { name: 'Average pay per year by job role · Engineering, India' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: 'By country' }))
    expect(window.location.search).toBe('?country=IN')
  })

  it('opens on what the address asks for, and on the biggest country if it makes no sense', async () => {
    window.history.replaceState(null, '', '/overview?country=US&by=department')
    fakeApi()
    const { unmount } = renderWithProviders(<OverviewPage />)
    expect(await screen.findByRole('heading', { name: 'Pay by department · United States' })).toBeInTheDocument()
    unmount()

    window.history.replaceState(null, '', '/overview?country=XX')
    renderWithProviders(<OverviewPage />)
    expect(await screen.findByRole('heading', { name: 'Average pay per year by time at ACME · India' })).toBeInTheDocument()
  })

  it('downloads every country in one file', async () => {
    fakeApi()
    renderWithProviders(<OverviewPage />)

    expect(await screen.findByRole('link', { name: 'Download to Excel' })).toHaveAttribute('href', '/api/overview/export')
  })

  it('says when it can’t load', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    renderWithProviders(<OverviewPage />)

    expect(await screen.findByText("Couldn't load the overview")).toBeInTheDocument()
  })
})

describe('ActiveEmployees', () => {
  const changeFrom = (first: number, now: number) => {
    const { unmount } = renderWithProviders(
      <ActiveEmployees months={[{ ...months[0], active: first }, { ...months[2], active: now }]} />,
    )
    const text = screen.getByTestId('active-change').textContent
    unmount()
    return text
  }

  it('says whether the number is going up, down or staying flat', () => {
    expect(changeFrom(100, 125)).toBe('Up 25 (25%) since Dec 2025')
    expect(changeFrom(100, 90)).toBe('Down 10 (10%) since Dec 2025')
    expect(changeFrom(100, 100)).toBe('No change since Dec 2025')
    expect(changeFrom(0, 5)).toBe('Up 5 since Dec 2025')
  })
})
