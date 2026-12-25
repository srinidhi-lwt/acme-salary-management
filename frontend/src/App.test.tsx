import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from './App'
import { renderWithProviders } from './test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('Main menu', () => {
  it('has every screen behind one button on a small screen, marking the one you are on', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    window.history.replaceState(null, '', '/pay-insights')
    renderWithProviders(<App />)

    await userEvent.click(screen.getByRole('button', { name: 'Menu' }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Overview', 'People & salaries', 'Pay insights', 'Pay changes', 'Appraisal cycles', 'Appraisal rules',
    ])
    expect(within(menu).getByRole('menuitem', { name: 'Pay insights' })).toHaveAttribute('aria-current', 'page')

    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Pay changes' }))
    expect(window.location.pathname).toBe('/pay-changes')
    expect(await screen.findByRole('heading', { name: 'Pay changes' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
  })
})
