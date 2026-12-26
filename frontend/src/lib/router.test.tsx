import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { renderWithProviders } from '../test/render'
import { Link } from './Link'
import { matchRoute, navigate, useRoute } from './router'

afterEach(() => window.history.replaceState(null, '', '/'))

describe('matchRoute', () => {
  it('knows the list and an employee page', () => {
    expect(matchRoute('/')).toEqual({ name: 'list' })
    expect(matchRoute('/rounds')).toEqual({ name: 'rounds' })
    expect(matchRoute('/rounds/15')).toEqual({ name: 'round', id: 15 })
    // The new address of the appraisal cycles.
    expect(matchRoute('/cycles')).toEqual({ name: 'rounds' })
    expect(matchRoute('/cycles/15')).toEqual({ name: 'round', id: 15 })
    expect(matchRoute('/cycles/15/review')).toEqual({ name: 'round_review', id: 15 })
    expect(matchRoute('/employees/5936')).toEqual({ name: 'employee', id: 5936 })
    expect(matchRoute('/employees/5936/')).toEqual({ name: 'employee', id: 5936 })
    expect(matchRoute('/raise-rules')).toEqual({ name: 'raise_rules' })
    expect(matchRoute('/appraisal-rules')).toEqual({ name: 'raise_rules' })
  })

  it('knows the pay changes page, and opens old pay insights links on the overview', () => {
    expect(matchRoute('/pay-insights')).toEqual({ name: 'overview' })
    expect(matchRoute('/pay-changes/')).toEqual({ name: 'pay_changes' })
  })

  it('treats anything else as not found', () => {
    expect(matchRoute('/employees/abc')).toEqual({ name: 'not_found' })
    expect(matchRoute('/payroll')).toEqual({ name: 'not_found' })
  })
})

function ShowRoute() {
  const route = useRoute()
  return <p>{route.name === 'employee' ? `employee ${route.id}` : route.name}</p>
}

describe('useRoute', () => {
  it('follows navigation and the back button', () => {
    render(<ShowRoute />)
    expect(screen.getByText('list')).toBeInTheDocument()

    act(() => navigate('/employees/42'))
    expect(screen.getByText('employee 42')).toBeInTheDocument()

    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.getByText('list')).toBeInTheDocument()
  })
})

describe('Link', () => {
  it('switches screens in place and carries state', async () => {
    renderWithProviders(<Link to="/employees/7" state={{ listSearch: '?country=IN' }}>Open</Link>)

    await userEvent.click(screen.getByRole('link', { name: 'Open' }))

    expect(window.location.pathname).toBe('/employees/7')
    expect(window.history.state).toEqual({ listSearch: '?country=IN' })
  })
})
