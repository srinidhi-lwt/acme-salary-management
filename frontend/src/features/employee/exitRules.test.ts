import { describe, expect, it } from 'vitest'

import { exitOutcome, exitWindow, suggestedLastDay, toIsoDate } from './exitRules'

const today = new Date(2026, 11, 18)

describe('exit rules', () => {
  it('allows today up to 60 days ahead, or only 1 week either side when let go', () => {
    const notice = exitWindow(today, false)
    expect([toIsoDate(notice.first), toIsoDate(notice.last)]).toEqual(['2026-12-18', '2027-02-16'])

    const letGo = exitWindow(today, true)
    expect([toIsoDate(letGo.first), toIsoDate(letGo.last)]).toEqual(['2026-12-11', '2026-12-25'])
  })

  it('suggests the end of the notice period, or today when leaving right away', () => {
    expect(suggestedLastDay(today, false)).toBe('2027-02-16')
    expect(suggestedLastDay(today, true)).toBe('2026-12-18')
  })

  it('says what saving will do', () => {
    expect(exitOutcome('Ben Harris', '2027-02-16', today)).toEqual({
      onNotice: true,
      text: 'Ben stays Active, tagged On notice, through the last working day, 16\u00a0Feb\u00a02027. From the next day, Ben is listed as Left. Pay changes stop now, except corrections.',
    })
    expect(exitOutcome('Ben Harris', '2026-12-18', today).onNotice).toBe(true)
    expect(exitOutcome('Ben Harris', '2026-12-17', today).text).toBe(
      'Ben is listed as Left straight away. Pay changes stop, except corrections.',
    )
  })
})
