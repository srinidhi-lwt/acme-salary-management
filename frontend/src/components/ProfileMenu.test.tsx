import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../test/render'
import { initials } from '../lib/format'
import { ProfileMenu } from './ProfileMenu'

afterEach(() => vi.unstubAllGlobals())

describe('ProfileMenu', () => {
  it('shows the person the app acts as, by name and role, the same as on what they record', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ name: 'Meera Iyer', role: 'HR Manager' })))
    renderWithProviders(<ProfileMenu />)

    expect(await screen.findByText('Meera Iyer')).toBeInTheDocument()
    expect(screen.getByText('MI')).toBeInTheDocument()
    expect(screen.getByText('HR Manager')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Open profile menu' }))
    expect(await screen.findByText('Signed in as Meera Iyer · HR Manager')).toBeInTheDocument()
  })

  it('makes initials from the first two words', () => {
    expect(initials('Meera Iyer')).toBe('MI')
    expect(initials('Sara')).toBe('S')
    expect(initials('')).toBe('')
  })
})
