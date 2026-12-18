import type { SalaryLine } from '../../api/employeeDetails'
import { parseDate } from '../../lib/format'

// The chart draws into a 1000 x 300 box; points are placed in percent.
export const WIDTH = 1000
export const HEIGHT = 300

// A round step that gives at most `maxTicks` gridlines above zero: 1, 2, 2.5 or 5 x 10^n.
export function niceStep(max: number, maxTicks = 6): number {
  if (max <= 0) return 1
  const rough = max / maxTicks
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough)
  return step ?? 10 * power
}

export type ChartPoint = { line: SalaryLine; x: number; y: number }

export type ChartGeometry = {
  top: number
  ticks: number[]
  years: { year: number; x: number }[]
  points: ChartPoint[]
  // SVG paths in the 1000 x 300 box: pay holds steady until the next change.
  line: string
  area: string
}

// `end` is today, or the exit date for someone who has left.
export function chartGeometry(lines: SalaryLine[], end: Date): ChartGeometry {
  const start = parseDate(lines[0].added_on)
  const span = Math.max(end.getTime() - start.getTime(), 1)
  const xOf = (date: Date) => ((date.getTime() - start.getTime()) / span) * 100

  const max = Math.max(...lines.map((l) => l.annual_salary))
  const step = niceStep(max)
  const top = Math.ceil(max / step) * step
  const yOf = (value: number) => 100 - (value / top) * 100

  const points = lines.map((line) => ({ line, x: xOf(parseDate(line.added_on)), y: yOf(line.annual_salary) }))

  const ticks: number[] = []
  for (let v = 0; v <= top; v += step) ticks.push(v)

  // One label per year, or every other year on long histories.
  const first = start.getFullYear() + 1
  const last = end.getFullYear()
  const every = last - first > 12 ? 2 : 1
  const years = []
  for (let year = first; year <= last; year += every) years.push({ year, x: xOf(new Date(year, 0, 1)) })

  const sx = (p: ChartPoint) => (p.x / 100) * WIDTH
  const sy = (p: ChartPoint) => (p.y / 100) * HEIGHT
  const line = points.map((p, i) => (i === 0 ? `M${sx(p)} ${sy(p)}` : `H${sx(p)} V${sy(p)}`)).join(' ') + ` H${WIDTH}`
  const area = `${line} V${HEIGHT} H${sx(points[0])} Z`

  return { top, ticks, years, points, line, area }
}
