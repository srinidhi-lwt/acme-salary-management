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
    window.history.replaceState(null, '', '/overview')
    renderWithProviders(<App />)

    await userEvent.click(screen.getByRole('button', { name: 'Menu' }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Overview', 'Employees & salaries', 'Appraisal cycles',
    ])
    expect(within(menu).getByRole('menuitem', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')

    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Appraisal cycles' }))
    expect(window.location.pathname).toBe('/cycles')
    expect(await screen.findByRole('heading', { name: 'Appraisal cycles' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
  })

  it('keeps the addresses of the pages that left it, with the rules under Appraisal cycles', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    window.history.replaceState(null, '', '/appraisal-rules?cycle=15')
    const { unmount } = renderWithProviders(<App />)
    expect(await screen.findByRole('heading', { name: 'Appraisal rules' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Appraisal cycles', hidden: true })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: '← Appraisal cycles' })).toHaveAttribute('href', '/cycles')
    unmount()

    window.history.replaceState(null, '', '/pay-changes')
    renderWithProviders(<App />)
    expect(await screen.findByRole('heading', { name: 'Pay changes' })).toBeInTheDocument()
  })
})
