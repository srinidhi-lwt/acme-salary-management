import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { EmployeeDetails } from '../../api/employeeDetails'
import { ben } from '../../test/fixtures'
import { renderWithProviders } from '../../test/render'
import { EmployeePage } from './EmployeePage'

// Answers the details call with `details`, and the save with `reply`.
function fakeApi(reply: { status: number; body: unknown }, details: EmployeeDetails = ben) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'PATCH' ? Response.json(reply.body, { status: reply.status }) : Response.json(details),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const saved = (changes: Partial<EmployeeDetails['employee']>) => ({ status: 200, body: { employee: { ...ben.employee, ...changes } } })

async function openForm() {
  renderWithProviders(<EmployeePage id={5936} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Edit details' }))
  return screen.getByRole('dialog', { name: /^Edit Ben Harris's details/ })
}

async function retype(form: HTMLElement, label: string, text: string) {
  const box = within(form).getByRole('textbox', { name: label })
  await userEvent.clear(box)
  if (text) await userEvent.type(box, text)
}

afterEach(() => vi.unstubAllGlobals())

describe('Edit details', () => {
  it("opens with today's name and email, and can't be saved until something changes", async () => {
    fakeApi(saved({}))
    const form = await openForm()

    expect(within(form).getByRole('textbox', { name: 'Full name' })).toHaveValue('Ben Harris')
    expect(within(form).getByRole('textbox', { name: 'Email' })).toHaveValue('ben.harris@acme.example')
    expect(within(form).getByRole('button', { name: 'Save changes' })).toBeDisabled()
    expect(form).toHaveTextContent('Country: a new country means new pay')
  })

  it('sends the tidied name and email, then confirms and closes', async () => {
    const fetchMock = fakeApi(saved({ full_name: 'Benjamin Harris', email: 'benjamin.harris@acme.example' }))
    const form = await openForm()

    await retype(form, 'Full name', '  Benjamin   Harris ')
    await retype(form, 'Email', 'Benjamin.Harris@ACME.example')
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))

    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!
    expect(patch[0]).toBe('/api/employees/5936')
    expect(JSON.parse(String(patch[1]!.body))).toEqual({ full_name: 'Benjamin Harris', email: 'benjamin.harris@acme.example' })
    const notice = await screen.findByRole('alert')
    expect(notice).toHaveTextContent('Details saved')
    expect(notice).toHaveTextContent("Benjamin Harris's name and email are updated.")
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('says what is wrong under each box, and keeps Save off', async () => {
    fakeApi(saved({}))
    const form = await openForm()

    await retype(form, 'Full name', '')
    await retype(form, 'Email', 'ben.harris')

    expect(within(form).getByText('Enter the full name')).toBeInTheDocument()
    expect(within(form).getByText('Enter a valid email, like name@acme.example')).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'Save changes' })).toBeDisabled()
  })

  it("shows the server's answer under the email, until the email is changed", async () => {
    fakeApi({
      status: 422,
      body: { errors: ['Email is already used by another employee'], field_errors: { email: ['Email is already used by another employee'] } },
    })
    const form = await openForm()

    await retype(form, 'Email', 'aarav.agarwal@acme.example')
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))

    expect(await within(form).findByText('Email is already used by another employee')).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'Save changes' })).toBeDisabled()

    await userEvent.type(within(form).getByRole('textbox', { name: 'Email' }), 'x')
    expect(within(form).queryByText('Email is already used by another employee')).not.toBeInTheDocument()
  })

  it('shows a problem that belongs to no box above the buttons', async () => {
    fakeApi({ status: 422, body: { errors: ['Ben Harris has left, so their details can\'t be changed'], field_errors: { base: ['x'] } } })
    const form = await openForm()

    await retype(form, 'Full name', 'Benjamin Harris')
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))

    expect(await within(form).findByText("Ben Harris has left, so their details can't be changed")).toBeInTheDocument()
  })

  it('is not offered for someone who has left', async () => {
    fakeApi(saved({}), { ...ben, employee: { ...ben.employee, status: 'exited', exited_on: '2026-12-01' } })
    renderWithProviders(<EmployeePage id={5936} />)

    expect(await screen.findByRole('button', { name: 'Edit details' })).toBeDisabled()
  })
})
