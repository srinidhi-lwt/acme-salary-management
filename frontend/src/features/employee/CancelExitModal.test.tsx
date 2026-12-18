import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { EmployeeDetails } from '../../api/employeeDetails'
import { ben } from '../../test/fixtures'
import { renderWithProviders } from '../../test/render'
import { EmployeePage } from './EmployeePage'

const recorded = {
  id: 7, kind: 'recorded' as const, last_working_day: '2027-02-16', let_go: false, cancels_id: null,
  note: 'Resigned', recorded_by: 'Meera Iyer', recorded_on: '2026-12-18',
}

const onNotice: EmployeeDetails = {
  ...ben,
  employee: { ...ben.employee, status: 'on_notice', exited_on: '2027-02-16' },
  exit: { last_working_day: '2027-02-16', let_go: false, recorded_by: 'Meera Iyer', recorded_on: '2026-12-18', note: 'Resigned' },
  exit_history: [recorded],
}

const backToActive = { employee: { ...ben.employee, status: 'active', exited_on: null } }

function fakeApi(details: EmployeeDetails, cancelReply = { status: 201, body: backToActive as unknown }) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'POST' ? Response.json(cancelReply.body, { status: cancelReply.status }) : Response.json(details),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function openCancel() {
  renderWithProviders(<EmployeePage id={5936} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Cancel exit' }))
  return screen.getByRole('dialog', { name: /^Cancel Ben Harris's exit\?/ })
}

afterEach(() => vi.unstubAllGlobals())

describe('Cancel exit', () => {
  it('is offered while on notice, in place of Record exit', async () => {
    fakeApi(onNotice)
    renderWithProviders(<EmployeePage id={5936} />)

    expect(await screen.findByRole('button', { name: 'Cancel exit' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record exit' })).not.toBeInTheDocument()
  })

  it('is not offered once the person has left', async () => {
    fakeApi({ ...onNotice, employee: { ...onNotice.employee, status: 'exited' } })
    renderWithProviders(<EmployeePage id={5936} />)

    expect(await screen.findByText(/Left 16 Feb 2027/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel exit' })).not.toBeInTheDocument()
  })

  it('asks yes or no, showing the person, the last working day and who recorded the exit; No sends nothing', async () => {
    const fetchMock = fakeApi(onNotice)
    const check = await openCancel()

    expect(check).toHaveTextContent('Ben Harris · ACM-05936')
    expect(check).toHaveTextContent('Last working day16 Feb 2027')
    expect(check).toHaveTextContent('Exit recorded byMeera Iyer, 18 Dec 2026')

    await userEvent.click(within(check).getByRole('button', { name: 'No, keep the exit' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('cancels with the optional reason, then closes', async () => {
    const fetchMock = fakeApi(onNotice)
    const check = await openCancel()

    await userEvent.type(within(check).getByRole('textbox', { name: /Why/ }), 'Resignation withdrawn')
    await userEvent.click(within(check).getByRole('button', { name: 'Yes, cancel exit' }))

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(post[0]).toBe('/api/employees/5936/exit/cancellation')
    expect(JSON.parse(String(post[1]!.body))).toEqual({ note: 'Resignation withdrawn' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('confirms that the exit was cancelled', async () => {
    fakeApi(onNotice)
    const check = await openCancel()

    await userEvent.click(within(check).getByRole('button', { name: 'Yes, cancel exit' }))

    const notice = await screen.findByRole('alert')
    expect(notice).toHaveTextContent('Exit cancelled')
    expect(notice).toHaveTextContent('Ben Harris is Active again. The cancelled exit stays in the exit history.')
  })

  it('shows what the server refused, and keeps the pop-up open', async () => {
    fakeApi(onNotice, { status: 422, body: { errors: ['Ben Harris has already left'] } })
    const check = await openCancel()

    await userEvent.click(within(check).getByRole('button', { name: 'Yes, cancel exit' }))

    expect(await within(check).findByText('Ben Harris has already left')).toBeInTheDocument()
  })
})

describe('Exit history', () => {
  it('lists every exit recorded or cancelled, newest first, with who and when', async () => {
    fakeApi({
      ...ben,
      exit_history: [
        recorded,
        { ...recorded, id: 8, kind: 'cancelled', last_working_day: null, cancels_id: 7, note: 'Resignation withdrawn', recorded_by: 'Sara Lim', recorded_on: '2027-01-05' },
      ],
    })
    renderWithProviders(<EmployeePage id={5936} />)

    expect(await screen.findByRole('heading', { name: 'Exit history' })).toBeInTheDocument()
    const cancelled = screen.getByText('Exit cancelled: back to Active').closest('div')!.parentElement!
    expect(cancelled).toHaveTextContent('Resignation withdrawn')
    expect(cancelled).toHaveTextContent('Sara Lim5 Jan 2027')
    const recordedRow = screen.getByText('Last working day 16 Feb 2027').closest('div')!.parentElement!
    expect(recordedRow).toHaveTextContent('Meera Iyer18 Dec 2026')
    expect(cancelled.compareDocumentPosition(recordedRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('is not shown for someone with no exits', async () => {
    fakeApi(ben)
    renderWithProviders(<EmployeePage id={5936} />)

    await screen.findByRole('heading', { name: 'Ben Harris' })
    expect(screen.queryByRole('heading', { name: 'Exit history' })).not.toBeInTheDocument()
  })
})
