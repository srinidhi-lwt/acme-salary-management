import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useListQuery } from './useListQuery'

afterEach(() => window.history.replaceState(null, '', '/'))

describe('useListQuery', () => {
  it('starts from the filters in the address', () => {
    window.history.replaceState(null, '', '/?country=IN&status=left')

    const { result } = renderHook(() => useListQuery())

    expect(result.current[0]).toMatchObject({ countries: ['IN'], status: 'left' })
  })

  it('writes changes to the address and returns to page 1', () => {
    window.history.replaceState(null, '', '/?page=4')
    const { result } = renderHook(() => useListQuery())

    act(() => result.current[1]({ type: 'contractor' }))

    expect(window.location.search).toBe('?type=contractor')
    expect(result.current[0].page).toBe(1)
  })

  it('follows the back button', () => {
    const { result } = renderHook(() => useListQuery())
    act(() => result.current[1]({ status: 'all' }))

    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })

    expect(result.current[0].status).toBe('active')
  })
})
