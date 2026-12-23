import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ben } from '../../test/fixtures'
import { renderWithProviders } from '../../test/render'
import { EmployeePage } from './EmployeePage'

function fakeApi(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })))
}

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('EmployeePage', () => {
  it('shows who the person is and their current job', async () => {
    fakeApi(200, ben)
    renderWithProviders(<EmployeePage id={5936} />)

    expect(await screen.findByRole('heading', { name: 'Ben Harris' })).toBeInTheDocument()
    expect(screen.getByText('ACM-05936')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getAllByText('Job title')[0].nextElementSibling).toHaveTextContent('Operations Head')
    expect(screen.getByText('India (INR)')).toBeInTheDocument()
  })

  it('shows bonuses and RSU grants apart from pay: the total, the last bonus and each grant', async () => {
    fakeApi(200, ben)
    renderWithProviders(<EmployeePage id={5936} />)

    const panel = await screen.findByTestId('bonus-and-rsus')
    expect(within(panel).getByText('Total RSUs granted').nextElementSibling).toHaveTextContent('₹4,40,000')
    expect(within(panel).getByText('2 grants · latest 1 Apr 2022')).toBeInTheDocument()
    expect(within(panel).getByText('Last bonus').nextElementSibling).toHaveTextContent('₹1,80,000')
    expect(within(panel).getByText('FY 2025–26 round · paid once')).toBeInTheDocument()
    const grants = within(screen.getByRole('table', { name: 'RSU grants' })).getAllByRole('row').slice(1)
    expect(grants.map((row) => row.textContent)).toEqual([
      '1 Apr 2022FY 2021–22 round₹1,40,000₹4,40,000',
      '18 Jun 2015Joining₹3,00,000₹3,00,000',
    ])
    const history = within(screen.getByRole('table', { name: 'Pay history' })).getAllByRole('row')
    expect(history[1]).toHaveTextContent('₹1,80,000')
    expect(history[14]).toHaveTextContent('₹1,00,000₹3,00,000')
  })

  it('shows a grant and bonus from a published round as upcoming, apart from the total so far', async () => {
    const published = {
      ...ben.salary_history[13], id: 15, added_on: '2027-04-01', is_current: false, upcoming: true,
      annual_salary: 2_805_000.5, review_cycle: 'FY 2026–27', bonus_amount: 204_000.25, rsu_grant_value: 255_000,
    }
    fakeApi(200, { ...ben, salary_history: [...ben.salary_history, published] })
    renderWithProviders(<EmployeePage id={5936} />)

    const panel = await screen.findByTestId('bonus-and-rsus')
    expect(within(panel).getByText('Total RSUs granted').nextElementSibling).toHaveTextContent('₹4,40,000')
    expect(within(panel).getByText(/2 grants · latest 1 Apr 2022 · next ₹2,55,000 on 1 Apr 2027/)).toBeInTheDocument()
    expect(within(panel).getByText(/next ₹2,04,000.25 on 1 Apr 2027/)).toBeInTheDocument()
    const first = within(screen.getByRole('table', { name: 'RSU grants' })).getAllByRole('row')[1]
    expect(first).toHaveTextContent('1 Apr 2027FY 2026–27 roundUpcoming₹2,55,000₹6,95,000')
  })

  it('shows the pay summary and every history line, newest first', async () => {
    fakeApi(200, ben)
    renderWithProviders(<EmployeePage id={5936} />)

    expect(await screen.findByText('Current yearly pay')).toBeInTheDocument()
    expect(screen.getByText('3.0×')).toBeInTheDocument()
    const rows = within(screen.getByRole('table', { name: 'Pay history' })).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(14)
    expect(rows[0]).toHaveTextContent('1 Apr 2026')
    expect(rows[0]).toHaveTextContent('Current')
    expect(rows[13]).toHaveTextContent('Joining')
  })

  it('shows someone on notice from their last working day, with no way to record or cancel an exit', async () => {
    fakeApi(200, { ...ben, employee: { ...ben.employee, exited_on: '2027-02-16', status: 'on_notice' } })
    renderWithProviders(<EmployeePage id={5936} />)

    expect(await screen.findByText('On notice · last day 16 Feb 2027')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record exit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel exit' })).not.toBeInTheDocument()
  })

  it('offers no way to change the details that come from the Joining and Leaving system', async () => {
    fakeApi(200, ben)
    renderWithProviders(<EmployeePage id={5936} />)

    expect(await screen.findByRole('button', { name: 'Record pay change' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument()
  })

  it('names who recorded each line, and tags only the latest as current', async () => {
    fakeApi(200, ben)
    renderWithProviders(<EmployeePage id={5936} />)

    const rows = within(await screen.findByRole('table', { name: 'Pay history' })).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('Sara Lim')
    expect(rows[0]).toHaveTextContent('Current')
    expect(rows[1]).toHaveTextContent('Daniel Brooks')
    expect(rows[1]).not.toHaveTextContent('Current')
    expect(screen.queryByText(/Replaced/)).not.toBeInTheDocument()
  })

  it('shows an upcoming line only in the pay history, with when it starts and when it was recorded', async () => {
    const upcoming = {
      ...ben.salary_history[13], id: 15, added_on: '2027-03-01', is_current: false, upcoming: true,
      recorded_on: '2026-12-18', annual_salary: 2_932_500, recorded_by: 'Meera Iyer', bonus_amount: null,
    }
    fakeApi(200, { ...ben, salary_history: [...ben.salary_history, upcoming] })
    renderWithProviders(<EmployeePage id={5936} />)

    const rows = within(await screen.findByRole('table', { name: 'Pay history' })).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('Upcoming · from 1 Mar 2027')
    expect(rows[0]).toHaveTextContent('Meera Iyeron 18 Dec 2026')
    expect(rows[1]).toHaveTextContent('Current')
    expect(rows[1]).toHaveTextContent('on 1 Apr 2026')
    // Today's pay and the chart stop at today: 14 points, not 15.
    expect(screen.getAllByText('₹25,50,000').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: /^\d+ \w+ \d{4}, / })).toHaveLength(14)
  })

  it('returns to the list with the filters it came from', async () => {
    fakeApi(200, ben)
    window.history.replaceState({ listSearch: '?country=IN' }, '', '/employees/5936')
    renderWithProviders(<EmployeePage id={5936} />)

    expect(screen.getByRole('link', { name: '← People & salaries' })).toHaveAttribute('href', '/?country=IN')
  })

  it('says so when there is no such employee', async () => {
    fakeApi(404, { error: 'No employee with id 999' })
    renderWithProviders(<EmployeePage id={999} />)

    expect(await screen.findByText('No such employee')).toBeInTheDocument()
  })

  it('marks people who have left', async () => {
    fakeApi(200, { ...ben, employee: { ...ben.employee, exited_on: '2025-10-31', status: 'exited' } })
    renderWithProviders(<EmployeePage id={5936} />)

    expect(await screen.findByText('Left 31 Oct 2025')).toBeInTheDocument()
  })

  it("shows the person's rating in each review cycle, and marks raises from a round", async () => {
    fakeApi(200, ben)
    renderWithProviders(<EmployeePage id={5936} />)

    const ratings = await screen.findByRole('table', { name: 'Ratings' })
    const rows = within(ratings).getAllByRole('row').slice(1).map((row: HTMLElement) => row.textContent)
    expect(rows).toEqual([
      'FY 2026–279/10 · Beyond expectations—23 Dec 2026',
      'FY 2025–268/10 · Met all expectations—15 Mar 2026',
      'FY 2021–229/10 · Beyond expectationsPromoted15 Mar 2022',
    ])
    expect(screen.getAllByText('FY 2025–26 round').length).toBeGreaterThan(0)
  })
})
