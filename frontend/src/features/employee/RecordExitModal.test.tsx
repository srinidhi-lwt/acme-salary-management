import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ben } from '../../test/fixtures'
import { renderWithProviders } from '../../test/render'
import { EmployeePage } from './EmployeePage'

// Answers the details call with Ben, and the exit call with `exitReply`.
function fakeApi(exitReply: { status: number; body: unknown }) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'POST' ? Response.json(exitReply.body, { status: exitReply.status }) : Response.json(ben),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// The yes/no pop-up that comes before anything is sent.
async function confirmExit() {
  const check = await screen.findByRole('dialog', { name: 'Record this exit?' })
  await userEvent.click(within(check).getByRole('button', { name: 'Yes, record exit' }))
}

async function openForm() {
  renderWithProviders(<EmployeePage id={5936} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Record exit' }))
  return screen.getByRole('dialog', { name: /^Record Ben Harris's exit/ })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 18, 10, 0))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Record exit', () => {
  it('fills in the end of the 60-day notice period, and says Ben stays active until then', async () => {
    fakeApi({ status: 201, body: {} })
    const form = await openForm()

    expect(within(form).getByTestId('last-working-day')).toHaveTextContent('16 Feb 2027')
    expect(within(form).getByText('Any day from today to 16 Feb 2027 (60 days)')).toBeInTheDocument()
    expect(within(form).getByText(/Ben stays Active, tagged On notice/)).toBeInTheDocument()
  })

  it('fills in today when they were let go, and offers only 1 week either side', async () => {
    fakeApi({ status: 201, body: {} })
    const form = await openForm()

    await userEvent.click(within(form).getByRole('checkbox', { name: /Let go, or contract ended/ }))

    expect(within(form).getByTestId('last-working-day')).toHaveTextContent('18 Dec 2026')
    expect(within(form).getByText('Any day from 11 Dec 2026 to 25 Dec 2026 (1 week either side)')).toBeInTheDocument()
    expect(within(form).getByText(/through the last working day, 18.Dec.2026/)).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: '11 December 2026' })).toBeEnabled()
    expect(within(form).getByRole('button', { name: '10 December 2026' })).toBeDisabled()
    expect(within(form).getByRole('button', { name: '25 December 2026' })).toBeEnabled()
    expect(within(form).getByRole('button', { name: '26 December 2026' })).toBeDisabled()
  })

  it('goes back to the end of the notice period when the tick is removed, and offers nothing later', async () => {
    fakeApi({ status: 201, body: {} })
    const form = await openForm()

    await userEvent.click(within(form).getByRole('checkbox', { name: /Let go/ }))
    await userEvent.click(within(form).getByRole('checkbox', { name: /Let go/ }))

    expect(within(form).getByTestId('last-working-day')).toHaveTextContent('16 Feb 2027')
    expect(within(form).getByRole('button', { name: '16 February 2027' })).toBeEnabled()
    expect(within(form).getByRole('button', { name: '17 February 2027' })).toBeDisabled()
  })

  it('sends the chosen day, the tick and the note, then closes', async () => {
    const fetchMock = fakeApi({ status: 201, body: { employee: ben.employee } })
    const form = await openForm()

    await userEvent.click(within(form).getByRole('checkbox', { name: /Let go/ }))
    await userEvent.click(within(form).getByRole('button', { name: '15 December 2026' }))
    await userEvent.type(within(form).getByRole('textbox', { name: /Note/ }), 'Contract ended early')
    await userEvent.click(within(form).getByRole('button', { name: 'Record exit' }))
    await confirmExit()

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(post[0]).toBe('/api/employees/5936/exit')
    expect(JSON.parse(String(post[1]!.body))).toEqual({
      last_working_day: '2026-12-15', immediate: true, note: 'Contract ended early',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('asks yes or no first, showing the person, last working day and note; No sends nothing', async () => {
    const fetchMock = fakeApi({ status: 201, body: {} })
    const form = await openForm()
    await userEvent.type(within(form).getByRole('textbox', { name: /Note/ }), 'Moving abroad')

    await userEvent.click(within(form).getByRole('button', { name: 'Record exit' }))

    const check = await screen.findByRole('dialog', { name: 'Record this exit?' })
    expect(check).toHaveTextContent('Ben Harris · ACM-05936')
    expect(check).toHaveTextContent('Last working day16 Feb 2027')
    expect(check).toHaveTextContent('Let go, or contract endedNo')
    expect(check).toHaveTextContent('“Moving abroad”')

    await userEvent.click(within(check).getByRole('button', { name: 'No, go back' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Record this exit?' })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: /^Record Ben Harris's exit/ })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('saves without a note, as the note is optional', async () => {
    const fetchMock = fakeApi({ status: 201, body: { employee: ben.employee } })
    const form = await openForm()

    await userEvent.click(within(form).getByRole('button', { name: 'Record exit' }))
    await confirmExit()

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(String(post[1]!.body))).toMatchObject({ last_working_day: '2027-02-16', note: '' })
  })

  it('shows what the server refused, and keeps the form open', async () => {
    fakeApi({ status: 422, body: { errors: ['An exit is already recorded for Ben Harris'] } })
    const form = await openForm()
    await userEvent.type(within(form).getByRole('textbox', { name: /Note/ }), 'Resigned')

    await userEvent.click(within(form).getByRole('button', { name: 'Record exit' }))
    await confirmExit()

    expect(await within(form).findByText('An exit is already recorded for Ben Harris')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('After recording an exit', () => {
  it('confirms it, saying the person is on notice until their last working day', async () => {
    fakeApi({ status: 201, body: { employee: { ...ben.employee, status: 'on_notice', exited_on: '2027-02-16' } } })
    const form = await openForm()

    await userEvent.click(within(form).getByRole('button', { name: 'Record exit' }))
    await confirmExit()

    const notice = await screen.findByRole('alert')
    expect(notice).toHaveTextContent('Exit recorded')
    expect(notice).toHaveTextContent('Ben Harris is On notice until their last working day, 16 Feb 2027.')
  })

  it('says the person is listed as Left when the last working day has passed', async () => {
    fakeApi({ status: 201, body: { employee: { ...ben.employee, status: 'exited', exited_on: '2026-12-15' } } })
    const form = await openForm()

    await userEvent.click(within(form).getByRole('checkbox', { name: /Let go/ }))
    await userEvent.click(within(form).getByRole('button', { name: '15 December 2026' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Record exit' }))
    await confirmExit()

    expect(await screen.findByRole('alert')).toHaveTextContent('Ben Harris is now listed as Left (last working day 15 Dec 2026).')
  })
})
