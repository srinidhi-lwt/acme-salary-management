import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../../test/render'
import { SearchBox } from './SearchBox'

describe('SearchBox', () => {
  it('searches once, after typing pauses', async () => {
    const onSearch = vi.fn()
    renderWithProviders(<SearchBox value="" onSearch={onSearch} />)

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search employees' }), 'rao')

    await waitFor(() => expect(onSearch).toHaveBeenCalledWith('rao'))
    expect(onSearch).toHaveBeenCalledTimes(1)
  })

  it('shows outside changes, such as Clear filters, without searching again', async () => {
    const onSearch = vi.fn()
    const { rerender } = renderWithProviders(<SearchBox value="rao" onSearch={onSearch} />)

    rerender(<SearchBox value="" onSearch={onSearch} />)

    expect(screen.getByRole('searchbox')).toHaveValue('')
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(onSearch).not.toHaveBeenCalled()
  })
})
