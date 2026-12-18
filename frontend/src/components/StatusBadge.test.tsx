import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderWithProviders } from '../test/render'
import { StatusBadge } from './StatusBadge'

describe('StatusBadge', () => {
  it('says On notice with the last working day while the notice is served', () => {
    renderWithProviders(<StatusBadge employee={{ status: 'on_notice', exited_on: '2027-02-16' }} />)
    expect(screen.getByText('On notice · last day 16 Feb 2027')).toBeInTheDocument()
  })

  it('says Left once the last working day has passed', () => {
    renderWithProviders(<StatusBadge employee={{ status: 'exited', exited_on: '2021-10-30' }} />)
    expect(screen.getByText('Left 30 Oct 2021')).toBeInTheDocument()
  })

  it('shows Active only where asked', () => {
    const { rerender } = renderWithProviders(<StatusBadge employee={{ status: 'active', exited_on: null }} />)
    expect(screen.queryByText('Active')).not.toBeInTheDocument()

    rerender(<StatusBadge employee={{ status: 'active', exited_on: null }} showActive />)
    expect(screen.getByText('Active')).toBeInTheDocument()
  })
})
