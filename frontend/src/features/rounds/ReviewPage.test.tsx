import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReviewCycleSummary } from '../../api/raiseRules'
import type { Publication, PublicationLine } from '../../api/rounds'
import { renderWithProviders } from '../../test/render'
import { ReviewPage } from './ReviewPage'

const cycle: ReviewCycleSummary = {
  id: 15, name: 'FY 2026–27', starts_on: '2026-04-01', ends_on: '2027-03-31', raise_effective_on: '2027-04-01',
  status: 'draft', reviews: 7847, in_round: 7617, batches: 1,
}

const line = (over: Partial<PublicationLine>): PublicationLine => ({
  employee_id: 1, full_name: 'Aarav Sharma', country: 'India', department: 'Engineering', score: 9, rated: true,
  promoted: false, half: false, percent: 15, job_title: 'Software Engineer', title_before: 'Software Engineer',
  currency: 'INR', salary_before: 1_000_000, salary_after: 1_150_000, variable_pay: null, rsu: null, rsu_held: null, ...over,
})

const india: Publication = {
  published: null, problems: [], months_early: 0, set_aside: [], all_people: 7386, all_promotions: 938,
  country_id: 2, department_id: 1,
  countries: [{ id: 2, name: 'India', people: 3026 }, { id: 3, name: 'United States', people: 1696 }],
  departments: [{ id: 1, name: 'Engineering', people: 120 }, { id: 4, name: 'Sales', people: 80 }],
  people: 120, promotions: 14, not_rated: 1, unchanged: 3,
  by_currency: [{ currency: 'INR', people: 120, salary_before: 2_000_000, salary_after: 2_215_000.5, variable_pay: 500_000, rsu: 90_000, rsu_held: 60_000 }],
  page: 1, per_page: 50,
  lines: [
    line({ promoted: true, percent: 25, job_title: 'Senior Software Engineer', salary_before: 900_000, salary_after: 1_125_000,
      rsu: 90_000, rsu_held: 40_000, variable_pay: 500_000 }),
    line({ employee_id: 5, full_name: 'Arjun Das', rated: false, half: true, percent: 2.5, salary_before: 800_000,
      salary_after: 820_000, rsu_held: 60_000 }),
  ],
}

function fakeApi({ publication = india, status = 'draft' }: { publication?: Publication; status?: string } = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/publication')) {
      const query = new URL(url, 'http://x').searchParams
      if (query.get('country_id') === '3') {
        return Response.json({ ...publication, country_id: 3, department_id: 4, departments: [{ id: 4, name: 'Sales', people: 9 }],
          people: 9, by_currency: [], lines: [line({ full_name: 'Olivia Brown', currency: 'USD', country: 'United States' })] })
      }
      if (query.get('department_id') === '4') {
        return Response.json({ ...publication, department_id: 4, people: 80, lines: [line({ full_name: 'Ishaan Patel', department: 'Sales' })] })
      }
      return Response.json({ ...publication, page: Number(query.get('page') ?? 1) })
    }
    if (url.endsWith('/publish') && init?.method === 'POST') return Response.json({ published: 7386, set_aside: publication.set_aside.length }, { status: 201 })
    return Response.json({ review_cycle: { ...cycle, status }, rules: { applied_by: 'Meera Iyer', applied_at: '2026-12-23T10:00:00Z' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const rows = () => within(screen.getByRole('table', { name: 'India · Engineering' })).getAllByRole('row')

afterEach(() => vi.unstubAllGlobals())

describe('Review page', () => {
  it('opens on the first country and department, with each person before and after, and no filters', async () => {
    fakeApi()
    renderWithProviders(<ReviewPage id={15} />)

    expect(await screen.findByRole('heading', { name: 'Review FY 2026–27 before publishing' })).toBeInTheDocument()
    expect(await screen.findByText('7,386 employees get a new pay line from 1 Apr 2027 · 938 promoted')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'India 3,026' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Engineering · 120' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()

    expect(screen.getByTestId('review-summary')).toHaveTextContent(
      '120 employees14 promotedpay ₹20,00,000 → ₹22,15,000.50RSUs held ₹60,000 → ₹1,50,0001 not rated: counted as 63 with a 0% raise: no change',
    )
    expect(rows()[0]).toHaveTextContent('EmployeeRatingPromotionSalary nowRaiseNew salaryRSUs heldNew RSUsVariable pay')
    // Promoted: title before under the name, the new title in Promotion.
    // RSUs carry forward: held before, then the grant and what they hold after.
    expect(rows()[1]).toHaveTextContent('Aarav SharmaSoftware Engineer9→ Senior Software Engineer₹9,00,000+25%₹11,25,000₹40,000+₹90,000₹1,30,000 held₹5,00,000')
    expect(rows()[2]).toHaveTextContent('Not rated: counted as 6')
    expect(rows()[2]).toHaveTextContent('Half: joined 6–12 months before')
    expect(rows()[2]).toHaveTextContent('—₹8,00,000+2.5%₹8,20,000₹60,000——')
    expect(screen.getByTestId('review-range')).toHaveTextContent('1–2 of 120 in India · Engineering')
  })

  it('moves country by country and department by department, asking the server for one pair', async () => {
    const fetchMock = fakeApi()
    renderWithProviders(<ReviewPage id={15} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Sales · 80' }))
    expect(await screen.findByText('Ishaan Patel')).toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/review_cycles/15/publication?country_id=2&department_id=4')

    await userEvent.click(screen.getByRole('tab', { name: 'United States 1,696' }))
    expect(await screen.findByText('Olivia Brown')).toBeInTheDocument()
    // A new country starts on its own first department.
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/review_cycles/15/publication?country_id=3')
    expect(screen.getByRole('button', { name: 'Sales · 9' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('pages 50 at a time', async () => {
    const fetchMock = fakeApi()
    renderWithProviders(<ReviewPage id={15} />)

    await userEvent.click(await screen.findByRole('button', { name: '3' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/review_cycles/15/publication?country_id=2&department_id=1&page=3'),
    )
    expect(await screen.findByTestId('review-range')).toHaveTextContent('101–102 of 120')
  })

  it('shows a spinner and fades the table while the next department loads', async () => {
    let release: () => void = () => {}
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('department_id=4')) {
        await new Promise<void>((resolve) => (release = resolve))
        return Response.json({ ...india, department_id: 4, lines: [line({ full_name: 'Ishaan Patel' })] })
      }
      if (url.includes('/publication')) return Response.json(india)
      return Response.json({ review_cycle: cycle, rules: null })
    }))
    renderWithProviders(<ReviewPage id={15} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Sales · 80' }))
    expect(await screen.findByTestId('review-loading')).toHaveTextContent('Loading…')
    expect(screen.getByRole('button', { name: 'Sales · 80' })).toHaveAttribute('aria-pressed', 'true')
    release()
    expect(await screen.findByText('Ishaan Patel')).toBeInTheDocument()
    expect(screen.queryByTestId('review-loading')).not.toBeInTheDocument()
  })

  it('publishes only after yes, from the page', async () => {
    const fetchMock = fakeApi()
    renderWithProviders(<ReviewPage id={15} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Publish cycle' }))
    expect(await screen.findByRole('dialog', { name: 'Publish FY 2026–27?' })).toHaveTextContent('Adds 7,386 new pay lines, from 1 Apr 2027')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'No, go back' }))
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)

    await userEvent.click(screen.getByRole('button', { name: 'Publish cycle' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, publish' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url, init]) => url === '/api/review_cycles/15/publish' && init?.method === 'POST')).toHaveLength(1),
    )
  })

  it('warns when it is early, on the page and before the last yes, and still lets HR publish', async () => {
    fakeApi({ publication: { ...india, months_early: 3 } })
    renderWithProviders(<ReviewPage id={15} />)

    expect(await screen.findByTestId('early')).toHaveTextContent('This is 3 months earlyThese raises start on 1 Apr 2027')
    await userEvent.click(screen.getByRole('button', { name: 'Publish cycle' }))
    const dialog = await screen.findByRole('dialog', { name: 'Publish FY 2026–27?' })
    expect(within(dialog).getByTestId('early')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Yes, publish' })).toBeEnabled()
  })

  it('lists the people set aside with why, and lets everyone else go ahead', async () => {
    fakeApi({
      publication: { ...india, set_aside: [{ employee_id: 9, full_name: 'Asha Rao', reason: 'Already has pay from 1 Apr 2027' }] },
    })
    renderWithProviders(<ReviewPage id={15} />)

    const aside = await screen.findByTestId('set-aside')
    expect(aside).toHaveTextContent('1 employee set aside for you')
    expect(aside).toHaveTextContent('Asha Rao · Already has pay from 1 Apr 2027')
    expect(within(aside).getByRole('link', { name: 'Asha Rao' })).toHaveAttribute('href', '/employees/9')
    expect(screen.queryByTestId('early')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Publish cycle' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, publish' }))
    expect(await screen.findByText('7,386 pay lines added, from 1 Apr 2027. 1 set aside for you.')).toBeInTheDocument()
  })

  it('says why it cannot publish, and keeps Publish off', async () => {
    fakeApi({ publication: { ...india, problems: ['Apply rules for FY 2026–27 first'] } })
    renderWithProviders(<ReviewPage id={15} />)

    expect(await screen.findByTestId('problems')).toHaveTextContent('Apply rules for FY 2026–27 first')
    expect(screen.getByRole('button', { name: 'Publish cycle' })).toBeDisabled()
  })

  it('after publishing, the same page shows the pay changes, read only', async () => {
    const fetchMock = fakeApi({ publication: { ...india, published: { by: 'Meera Iyer', at: '2026-12-25T10:12:00Z' } }, status: 'raised' })
    renderWithProviders(<ReviewPage id={15} />)

    expect(await screen.findByRole('heading', { name: 'FY 2026–27 pay changes' })).toBeInTheDocument()
    expect(await screen.findByTestId('published-by')).toHaveTextContent(
      'Published by Meera Iyer on 25 Dec 2026, 15:42 IST · 7,386 employees got a new pay line from 1 Apr 2027 · 938 promoted',
    )
    expect(screen.getByText('Published · read only')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish cycle' })).not.toBeInTheDocument()
    expect(rows()[0]).toHaveTextContent('Salary before')
    expect(screen.getByTestId('review-summary')).toHaveTextContent('120 employees changed')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })
})
