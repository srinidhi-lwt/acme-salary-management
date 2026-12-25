import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { PayChangeRow } from '../../api/payChanges'
import { renderWithProviders } from '../../test/render'
import { PayChangesPage } from './PayChangesPage'
import { sinceChoices } from './sinceChoices'

const change = (over: Partial<PayChangeRow>): PayChangeRow => ({
  id: 1, employee_id: 7, code: 'ACM-00007', full_name: 'Aarav Joshi', country: 'India', department: 'Sales', reason: 'promotion',
  added_on: '2027-04-01', upcoming: true, title_before: 'Sales Executive', job_title: 'Account Manager', currency: 'INR',
  salary_before: 906_774.92, salary_after: 1_079_062.15, percent: 19, review_cycle: 'FY 2026–27', recorded_by: 'Meera Iyer', note: null, ...over,
})

function fakeApi(total = 113) {
  const changes = [change({}), change({ id: 2, full_name: 'Ana Zhang', reason: 'correction', upcoming: false, added_on: '2026-04-01',
    title_before: 'Account Manager', salary_before: 1_000_000, salary_after: 900_000, percent: -10, note: 'Extra zero' })]
  const fetchMock = vi.fn(async (url: string) => {
    if (url.startsWith('/api/filter_options')) {
      return Response.json({ countries: [{ code: 'IN', name: 'India', currency: 'INR' }], departments: [{ id: 4, name: 'Sales', job_titles: [] }] })
    }
    return Response.json({ changes: total ? changes : [], meta: { total, page: 1, per_page: 50 } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const choose = async (label: string, option: string) => {
  await userEvent.click(screen.getAllByLabelText(label)[0])
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

beforeEach(() => window.history.replaceState(null, '', '/pay-changes'))
afterEach(() => vi.unstubAllGlobals())

describe('Pay changes page', () => {
  it('lists each change with the pay and job before it', async () => {
    fakeApi()
    renderWithProviders(<PayChangesPage />)

    const rows = within(await screen.findByRole('table', { name: 'Pay changes' })).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Aarav JoshiSales · IndiaPromotionAccount Managerwas Sales Executive1 Apr 2027Upcoming₹9,06,774.92₹10,79,062.15+19.0%')
    expect(rows[2]).toHaveTextContent('CorrectionExtra zeroAccount Manager1 Apr 2026₹10,00,000₹9,00,000−10.0%')
    expect(screen.getByRole('link', { name: 'Aarav Joshi' })).toHaveAttribute('href', '/employees/7')
    expect(screen.getByTestId('changes-count')).toHaveTextContent('113 changes')
  })

  it('answers "who got promoted in Sales in India?", in the address and the download too', async () => {
    const fetchMock = fakeApi()
    renderWithProviders(<PayChangesPage />)
    await screen.findByRole('table')

    await choose('Reason', 'Promotion')
    await choose('Country', 'India')
    await choose('Team', 'Sales')

    await waitFor(() => expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/pay_changes?reason=promotion&country=IN&department=4&page=1'))
    expect(window.location.search).toBe('?reason=promotion&country=IN&department=4')
    expect(screen.getByRole('link', { name: 'Download to Excel' })).toHaveAttribute('href', '/api/pay_changes/export?reason=promotion&country=IN&department=4')

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(window.location.search).toBe('')
  })

  it('goes back to the first page when a filter changes', async () => {
    const fetchMock = fakeApi()
    renderWithProviders(<PayChangesPage />)
    await userEvent.click(await screen.findByRole('button', { name: '3' }))
    await waitFor(() => expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/pay_changes?page=3'))

    await choose('Reason', 'Correction')
    await waitFor(() => expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/pay_changes?reason=correction&page=1'))
  })

  it('says when nothing matches', async () => {
    fakeApi(0)
    renderWithProviders(<PayChangesPage />)

    expect(await screen.findByText('No pay changes match these filters.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download to Excel' })).toBeDisabled()
  })

  it('offers this year, the last 12 months and the last 3 years', () => {
    expect(sinceChoices(new Date(2026, 11, 25))).toEqual([
      { value: '2026-01-01', label: 'Since Jan 2026' }, { value: '2025-12-25', label: 'Last 12 months' }, { value: '2023-12-25', label: 'Last 3 years' },
    ])
    expect(sinceChoices(new Date(2028, 1, 29))[1].value).toBe('2027-02-28')
  })
})
