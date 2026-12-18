import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ben } from '../../test/fixtures'
import { renderWithProviders } from '../../test/render'
import { withChanges } from './payHistory'
import { SalaryChart } from './SalaryChart'

describe('SalaryChart', () => {
  it('has one point per history line, each described in words', () => {
    renderWithProviders(<SalaryChart lines={withChanges(ben.salary_history)} until={null} />)

    expect(screen.getAllByRole('button')).toHaveLength(14)
    expect(screen.getByRole('button', { name: '1 Apr 2022, Promotion, ₹17,30,000, +24.5%' })).toBeInTheDocument()
  })

  it('shows a point\'s details on hover and hides them after', async () => {
    renderWithProviders(<SalaryChart lines={withChanges(ben.salary_history)} until={null} />)
    const promotion = screen.getByRole('button', { name: /Promotion/ })

    await userEvent.hover(promotion)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Operations Head')

    await userEvent.unhover(promotion)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('has no Adjustment in the legend: an old adjustment is drawn as a correction, saying what it was saved as', () => {
    renderWithProviders(<SalaryChart lines={withChanges(ben.salary_history)} until={null} />)

    expect(screen.getByText('Joining or annual raise')).toBeInTheDocument()
    expect(screen.queryByText('Adjustment')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '1 Oct 2020, Correction (saved as Adjustment), ₹12,60,000, +14.5%' }),
    ).toBeInTheDocument()
  })

  it('labels the axis in the person\'s currency', () => {
    renderWithProviders(<SalaryChart lines={withChanges(ben.salary_history)} until={null} />)

    expect(screen.getByText('₹1Cr')).toBeInTheDocument()
  })
})
