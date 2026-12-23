import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Employee, PeopleStats } from '../../api/employees'
import type { FilterOptions } from '../../api/filterOptions'
import { renderWithProviders } from '../../test/render'
import { EmployeesPage } from './EmployeesPage'

const ananya: Employee = {
  id: 42,
  code: 'ACM-00042',
  full_name: 'Ananya Rao',
  email: 'ananya.rao@acme.example',
  country_code: 'IN',
  country_name: 'India',
  employment_type: 'full_time',
  joined_on: '2019-06-03',
  exited_on: null,
  status: 'active',
  job_title: 'Lead Engineer',
  department: 'Engineering',
  annual_salary: 2_160_000,
  currency: 'INR',
  upcoming_salary: null,
}

const options: FilterOptions = {
  countries: [{ code: 'IN', name: 'India', currency: 'INR' }],
  departments: [{ id: 1, name: 'Engineering', job_titles: [{ id: 3, title: 'Lead Engineer', level: 3 }] }],
}

const stats: PeopleStats = {
  people: 8899,
  on_notice: 4,
  by_employment_type: { full_time: 7847, contractor: 1052 },
  joined_last_year: 1607,
  left_last_year: 458,
  by_country: [
    { code: 'IN', name: 'India', currency: 'INR', people: 3638, average_salary: 1402870, lowest_salary: 530000, highest_salary: 8090000 },
  ],
  by_department: [{ name: 'Engineering', people: 3532 }, { name: 'Sales', people: 1345 }],
}

// A stand-in server: filter options, stats, and one page of employees.
function fakeApi(employees: Employee[] = [ananya]) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.startsWith('/api/filter_options')) return Response.json(options)
    if (url.startsWith('/api/employees/stats')) return Response.json({ ...stats, people: employees.length ? stats.people : 0 })
    return Response.json({ employees, meta: { total: employees.length, page: 1, per_page: 50 } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const employeeRequests = (fetchMock: ReturnType<typeof fakeApi>) =>
  fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith('/api/employees') && !url.startsWith('/api/employees/stats'))

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('EmployeesPage', () => {
  it('shows stats for everyone the filters find, and asks for them with the same filters', async () => {
    const fetchMock = fakeApi()
    window.history.replaceState(null, '', '/?country=IN')
    renderWithProviders(<EmployeesPage />)

    expect(await screen.findByTestId('stat-Active people')).toHaveTextContent('Active people8,8994 on notice')
    expect(screen.getByTestId('stat-Full-time · Contractors')).toHaveTextContent('7,847 · 1,05288% full-time')
    expect(screen.getByTestId('stat-Left · last 12 months')).toHaveTextContent('458')
    expect(within(screen.getByRole('table', { name: 'Pay by country' })).getAllByRole('row')[1]).toHaveTextContent(
      'India3,638₹14,02,870₹5,30,000₹80,90,000',
    )
    expect(screen.getByRole('list', { name: 'People by department' })).toHaveTextContent('Engineering3,532Sales1,345')

    const statsUrl = fetchMock.mock.calls.map(([url]) => String(url)).find((url) => url.startsWith('/api/employees/stats'))!
    expect(statsUrl).toContain('country=IN')
    expect(statsUrl).not.toContain('page=')
    expect(statsUrl).not.toContain('sort=')
  })

  it('lists active people, 50 a page, with the match count', async () => {
    const fetchMock = fakeApi()
    renderWithProviders(<EmployeesPage />)

    expect(await screen.findByText('Ananya Rao')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'People & salaries' })).toBeInTheDocument()
    expect(screen.getByTestId('showing')).toHaveTextContent('Showing 1–1 of 1')
    expect(screen.getByText('₹21,60,000')).toBeInTheDocument()
    expect(employeeRequests(fetchMock)[0]).toContain('status=active')
    expect(employeeRequests(fetchMock)[0]).toContain('per_page=50')
  })

  it('tags pay recorded ahead of its date under the email; the salary column stays today\'s pay', async () => {
    fakeApi([
      { ...ananya, upcoming_salary: { annual_salary: 2_400_000, added_on: '2027-01-01', reason: 'promotion' } },
      { ...ananya, id: 43, full_name: 'Ravi Shah', annual_salary: 1_000_000, upcoming_salary: { annual_salary: 900_000, added_on: '2027-02-01', reason: 'correction' } },
    ])
    renderWithProviders(<EmployeesPage />)

    expect(await screen.findByText('₹21,60,000')).toBeInTheDocument()
    expect(screen.getByText('Promotion · ₹24,00,000 from 1 Jan 2027')).toBeInTheDocument()
    expect(screen.getByText('Correction · ₹9,00,000 from 1 Feb 2027')).toBeInTheDocument()
  })

  it('asks the server again when a filter changes, and keeps it in the address', async () => {
    const fetchMock = fakeApi()
    renderWithProviders(<EmployeesPage />)
    await screen.findByText('Ananya Rao')

    await userEvent.click(screen.getByRole('radio', { name: 'Left' }))

    await waitFor(() => expect(employeeRequests(fetchMock).at(-1)).toContain('status=left'))
    expect(window.location.search).toBe('?status=left')
    expect(screen.getByRole('button', { name: 'Remove People who left' })).toBeInTheDocument()
  })

  it('lists the people on notice', async () => {
    const fetchMock = fakeApi()
    renderWithProviders(<EmployeesPage />)
    await screen.findByText('Ananya Rao')

    await userEvent.click(screen.getByRole('radio', { name: 'On notice' }))

    await waitFor(() => expect(employeeRequests(fetchMock).at(-1)).toContain('status=on_notice'))
    expect(window.location.search).toBe('?status=on_notice')
    expect(screen.getByRole('button', { name: 'Remove On notice' })).toBeInTheDocument()
  })

  it('says when no one matches, and Clear filters starts over', async () => {
    window.history.replaceState(null, '', '/?q=zzzz&type=contractor')
    fakeApi([])
    renderWithProviders(<EmployeesPage />)

    expect(await screen.findByText('No one matches these filters')).toBeInTheDocument()

    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' })
    await userEvent.click(clearButtons[clearButtons.length - 1])

    expect(window.location.search).toBe('')
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })

  it('only offers salary sorting once exactly one country is chosen', async () => {
    fakeApi()
    const { unmount } = renderWithProviders(<EmployeesPage />)
    await screen.findByText('Ananya Rao')
    expect(screen.getByText('Pick one country to sort')).toBeInTheDocument()
    unmount()

    window.history.replaceState(null, '', '/?country=IN')
    renderWithProviders(<EmployeesPage />)
    await screen.findByText('Ananya Rao')

    await userEvent.click(screen.getByRole('button', { name: /Current yearly salary/ }))
    expect(window.location.search).toBe('?country=IN&sort=salary')
  })

  it('opens a person from their row, carrying the list\'s filters for Back', async () => {
    window.history.replaceState(null, '', '/?country=IN')
    fakeApi()
    renderWithProviders(<EmployeesPage />)

    await userEvent.click(await screen.findByRole('cell', { name: 'Lead Engineer' }))

    expect(window.location.pathname).toBe('/employees/42')
    expect(window.history.state).toEqual({ listSearch: '?country=IN' })
  })

  it('makes each name a real link to the person', async () => {
    fakeApi()
    renderWithProviders(<EmployeesPage />)

    expect(await screen.findByRole('link', { name: 'Ananya Rao' })).toHaveAttribute('href', '/employees/42')
  })
})
