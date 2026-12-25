import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { EmployeeDetails } from '../../api/employeeDetails'
import { ben } from '../../test/fixtures'
import { renderWithProviders } from '../../test/render'
import { EmployeePage } from './EmployeePage'

// Ben: Operations Head on ₹25,50,000 since 1 Apr 2026 (no higher title).
function fakeApi(details: EmployeeDetails = ben, reply = { status: 201, body: { employee: { ...ben.employee, annual_salary: 2_932_500 } } as unknown }) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'POST' ? Response.json(reply.body, { status: reply.status }) : Response.json(details),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const posted = (fetchMock: ReturnType<typeof fakeApi>) => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')

async function openForm() {
  renderWithProviders(<EmployeePage id={5936} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Record pay change' }))
  return screen.getByRole('dialog', { name: /^Record Ben Harris's pay change/ })
}

const salaryBox = (form: HTMLElement) => within(form).getByRole('textbox', { name: 'New yearly salary (INR)' })

// The fixture's months are from 18 Dec 2026.
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 18, 10) }))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Record pay change', () => {
  it('shows the current pay above the new one, and offers months from the 1st, newest first', async () => {
    fakeApi()
    const form = await openForm()

    expect(within(form).getByTestId('current-pay')).toHaveTextContent('₹25,50,000')
    expect(within(form).getAllByLabelText('Applies from')[0]).toHaveValue('December 2026')
    expect(within(form).getAllByRole('radio').map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^Annual raise/), expect.stringMatching(/^Promotion/), expect.stringMatching(/^Correction/),
    ])
  })

  it('fills the amount from a quick pick and records it, then confirms', async () => {
    const fetchMock = fakeApi()
    const form = await openForm()

    await userEvent.click(within(form).getByRole('button', { name: '+15%' }))
    expect(within(form).getByTestId('pay-change-line')).toHaveTextContent('₹25,50,000 → ₹29,32,500 · +15.0%')
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))

    const [post] = posted(fetchMock)
    expect(post[0]).toBe('/api/employees/5936/salary_changes')
    expect(JSON.parse(String(post[1]!.body))).toEqual({
      reason: 'annual_raise', added_on: '2026-12-01', annual_salary: 2_932_500, job_title_id: 3, note: '',
    })
    const notice = await screen.findByRole('alert')
    expect(notice).toHaveTextContent('Pay change recorded')
    expect(notice).toHaveTextContent('Ben Harris: ₹25,50,000 → ₹29,32,500 (+15.0%), from 1 Dec 2026.')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('turns the box red past +30%, and sends nothing', async () => {
    const fetchMock = fakeApi()
    const form = await openForm()

    await userEvent.type(salaryBox(form), '3400000')
    expect(within(form).getByText('At most 30% more: up to ₹33,15,000')).toBeInTheDocument()
    expect(salaryBox(form)).toHaveAttribute('aria-invalid', 'true')

    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    expect(posted(fetchMock)).toHaveLength(0)
  })

  it('offers only what recent raises have left, month by month', async () => {
    const highest_by_month = { ...ben.pay_change!.highest_by_month, '2026-12-01': 2_805_000 }
    fakeApi({ ...ben, pay_change: { ...ben.pay_change!, highest_by_month } })
    const form = await openForm()

    expect(within(form).getByText('Up to ₹28,05,000: raises in the last 12 months can add up to 30%')).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: '+15%' })).toBeDisabled()

    await userEvent.click(within(form).getAllByLabelText('Applies from')[0])
    await userEvent.click(screen.getByRole('option', { name: 'January 2027 · upcoming' }))
    expect(within(form).getByText('Up to ₹33,15,000 (+30%)')).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: '+15%' })).toBeEnabled()
  })

  it('lets a correction bring pay down within 30%, with a note', async () => {
    const fetchMock = fakeApi()
    const form = await openForm()

    await userEvent.click(within(form).getByRole('radio', { name: /Correction/ }))
    expect(within(form).queryByRole('button', { name: '+15%' })).not.toBeInTheDocument()
    expect(within(form).getByText('Allowed: ₹17,85,000 to ₹33,15,000')).toBeInTheDocument()

    await userEvent.type(salaryBox(form), '1700000')
    expect(within(form).getByText('Must be within 30% of the current pay: ₹17,85,000 to ₹33,15,000')).toBeInTheDocument()

    await userEvent.clear(salaryBox(form))
    await userEvent.type(salaryBox(form), '2450000')
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    expect(await within(form).findByText(/A note is needed for a correction/)).toBeInTheDocument()
    expect(posted(fetchMock)).toHaveLength(0)

    await userEvent.type(within(form).getByRole('textbox', { name: /Note/ }), 'Typed 25,50,000 instead of 24,50,000')
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(posted(fetchMock)).toHaveLength(1))
    expect(JSON.parse(String(posted(fetchMock)[0][1]!.body))).toMatchObject({ reason: 'correction', annual_salary: 2_450_000 })
  })

  it('offers a promotion only to a higher title in the same department', async () => {
    fakeApi({
      ...ben,
      employee: { ...ben.employee, job_title: 'Operations Manager' },
      pay_change: { ...ben.pay_change!, current_job_title_id: 2, promotion_titles: [{ id: 3, title: 'Operations Head' }] },
    })
    const form = await openForm()

    await userEvent.click(within(form).getByRole('radio', { name: /Promotion/ }))

    expect(within(form).getAllByLabelText('Job title')[0]).toHaveValue('Operations Head')
  })

  it("says so when there is no higher title, and won't save", async () => {
    fakeApi()
    const form = await openForm()

    await userEvent.click(within(form).getByRole('radio', { name: /Promotion/ }))

    expect(within(form).getByText('There is no higher title in Operations')).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'Save changes' })).toBeDisabled()
  })

  it('offers only a correction once an exit is recorded', async () => {
    fakeApi({ ...ben, pay_change: { ...ben.pay_change!, reasons: ['correction'] } })
    const form = await openForm()

    expect(within(form).getAllByRole('radio').map((r) => r.textContent)).toEqual([expect.stringMatching(/^Correction/)])
  })

  it('offers 2 months back to 3 ahead, marks months ahead as upcoming, and says so once saved', async () => {
    const fetchMock = fakeApi()
    const form = await openForm()

    await userEvent.click(within(form).getAllByLabelText('Applies from')[0])
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'March 2027 · upcoming', 'February 2027 · upcoming', 'January 2027 · upcoming',
      'December 2026', 'November 2026', 'October 2026',
    ])
    await userEvent.click(screen.getByRole('option', { name: 'March 2027 · upcoming' }))
    expect(within(form).getByText("Upcoming: today's pay stays as it is until 1 Mar 2027")).toBeInTheDocument()

    await userEvent.click(within(form).getByRole('button', { name: '+15%' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))

    expect(JSON.parse(String(posted(fetchMock)[0][1]!.body))).toMatchObject({ added_on: '2027-03-01' })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "from 1 Mar 2027. Upcoming: today's pay stays as it is until then.",
    )
  })

  it('while a change is upcoming, offers only a correction to it, from its month', async () => {
    fakeApi({
      ...ben,
      pay_change: {
        ...ben.pay_change!,
        reasons: ['correction'],
        months: ['2027-03-01'],
        base: { annual_salary: 2_932_500, added_on: '2027-03-01', job_title: 'Operations Head', upcoming: true },
      },
    })
    const form = await openForm()

    expect(within(form).getByText('A change from 1 Mar 2027 is coming up')).toBeInTheDocument()
    expect(within(form).getByText('Upcoming yearly salary')).toBeInTheDocument()
    expect(within(form).getByTestId('current-pay')).toHaveTextContent('₹29,32,500')
    expect(within(form).getAllByLabelText('Applies from')[0]).toHaveValue('March 2027 · upcoming')
  })

  it("shows the server's answer under the field it is about", async () => {
    fakeApi(ben, {
      status: 422,
      body: { errors: ['Added on must be the 1st of a month'], field_errors: { added_on: ['Added on must be the 1st of a month'] } },
    })
    const form = await openForm()

    await userEvent.click(within(form).getByRole('button', { name: '+20%' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))

    expect(await within(form).findByText('Added on must be the 1st of a month')).toBeInTheDocument()
  })
})
