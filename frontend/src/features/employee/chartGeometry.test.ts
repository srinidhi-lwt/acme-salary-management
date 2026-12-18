import { describe, expect, it } from 'vitest'

import { ben } from '../../test/fixtures'
import { chartGeometry, niceStep } from './chartGeometry'

describe('niceStep', () => {
  it('picks round gridline steps', () => {
    expect(niceStep(2_550_000)).toBe(500_000)
    expect(niceStep(9_300_000)).toBe(2_000_000)
    expect(niceStep(118_000)).toBe(20_000)
  })
})

describe('chartGeometry', () => {
  const today = new Date(2026, 11, 18)
  const chart = chartGeometry(ben.salary_history, today)

  it('scales to the highest pay ever recorded, typo included', () => {
    expect(chart.top).toBe(10_000_000)
    expect(chart.ticks).toEqual([0, 2_000_000, 4_000_000, 6_000_000, 8_000_000, 10_000_000])
  })

  it('places joining on the left and runs to today on the right', () => {
    expect(chart.points[0].x).toBe(0)
    expect(chart.points[0].y).toBeCloseTo(91.5)
    expect(chart.line.endsWith('H1000')).toBe(true)
  })

  it('steps: pay stays level until the next change', () => {
    expect(chart.line.startsWith('M0 274.5 H')).toBe(true)
    expect(chart.points).toHaveLength(14)
  })

  it('labels each year from the first full one', () => {
    expect(chart.years.map((y) => y.year)).toEqual([2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026])
  })

  it('copes with a single line on the day of joining', () => {
    const one = chartGeometry([ben.salary_history[0]], new Date(2015, 5, 18))
    expect(one.points[0].x).toBe(0)
    expect(one.line).toContain('H1000')
  })
})
