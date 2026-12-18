import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../../test/render'
import { MultiPick } from './MultiPick'

const countries = [
  { value: 'IN', label: 'India' },
  { value: 'US', label: 'United States' },
]

describe('MultiPick', () => {
  it('adds and removes a choice when its tick is clicked', async () => {
    const onChange = vi.fn()
    renderWithProviders(<MultiPick label="Country" data={countries} value={['IN']} onChange={onChange} />)

    await userEvent.click(screen.getByRole('button', { name: 'Country, 1 chosen' }))
    await userEvent.click(await screen.findByRole('option', { name: 'United States' }))
    expect(onChange).toHaveBeenLastCalledWith(['IN', 'US'])

    await userEvent.click(screen.getByRole('option', { name: 'India' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('finds options by typing, across groups', async () => {
    const groups = [
      { group: 'Engineering', items: [{ value: '1', label: 'Lead Engineer' }] },
      { group: 'Sales', items: [{ value: '2', label: 'Sales Executive' }] },
    ]
    renderWithProviders(<MultiPick label="Job title" searchable data={groups} value={[]} onChange={() => {}} />)

    await userEvent.click(screen.getByRole('button', { name: 'Job title' }))
    await userEvent.type(await screen.findByPlaceholderText('Find a job title'), 'sales')

    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Sales Executive'])
  })
})
