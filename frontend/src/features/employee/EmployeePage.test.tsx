import { screen } from '@testing-library/react'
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
    expect(screen.getByText('Operations Head')).toBeInTheDocument()
    expect(screen.getByText('India (INR)')).toBeInTheDocument()
  })

  it('returns to the list with the filters it came from', async () => {
    fakeApi(200, ben)
    window.history.replaceState({ listSearch: '?country=IN' }, '', '/employees/5936')
    renderWithProviders(<EmployeePage id={5936} />)

    expect(screen.getByRole('link', { name: '← People & pay' })).toHaveAttribute('href', '/?country=IN')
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
})
