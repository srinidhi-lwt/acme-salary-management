import { Alert, Button, Group, Modal, Paper, Stack, Text, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import { editDetails } from '../../api/editDetails'
import type { Employee } from '../../api/employees'

type Props = { employee: Employee; opened: boolean; onClose: () => void }

const MAX_NAME = 120
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Tidied the way the server saves them, so "no change" is judged fairly.
const tidyName = (name: string) => name.trim().replace(/\s+/g, ' ')
const tidyEmail = (email: string) => email.trim().toLowerCase()

function nameProblem(name: string) {
  if (!name) return 'Enter the full name'
  if (name.length > MAX_NAME) return `Keep it to ${MAX_NAME} characters`
  return null
}

function emailProblem(email: string) {
  if (!email) return 'Enter an email'
  if (!EMAIL_SHAPE.test(email)) return 'Enter a valid email, like name@acme.example'
  return null
}

// Full name and email are the only details HR edits directly.
export function EditDetailsModal({ employee, opened, onClose }: Props) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size={480}
      radius="md"
      padding={24}
      title={
        <div>
          <Text fw={700} size="lg">
            Edit {employee.full_name}&apos;s details
          </Text>
          <Text size="sm" c="dimmed">
            Only the name and email can be changed here
          </Text>
        </div>
      }
      styles={{ header: { alignItems: 'flex-start' } }}
    >
      {opened && <DetailsForm employee={employee} onDone={onClose} />}
    </Modal>
  )
}

function DetailsForm({ employee, onDone }: { employee: Employee; onDone: () => void }) {
  const [name, setName] = useState(employee.full_name)
  const [email, setEmail] = useState(employee.email)
  // What the server refused, per field, until that field is changed again.
  const [serverErrors, setServerErrors] = useState<Record<string, string[]>>({})
  const queryClient = useQueryClient()

  const tidiedName = tidyName(name)
  const tidiedEmail = tidyEmail(email)
  const nameError = nameProblem(tidiedName) ?? serverErrors.full_name?.[0] ?? null
  const emailError = emailProblem(tidiedEmail) ?? serverErrors.email?.[0] ?? null
  const changed = tidiedName !== employee.full_name || tidiedEmail !== employee.email

  const save = useMutation({
    mutationFn: () => editDetails(employee.id, { full_name: tidiedName, email: tidiedEmail }),
    onSuccess: async ({ employee: saved }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['employee', employee.id] }),
        queryClient.invalidateQueries({ queryKey: ['employees'] }),
      ])
      onDone()
      notifications.show({ color: 'green', title: 'Details saved', message: savedMessage(employee, saved) })
    },
    onError: (error) => setServerErrors(error instanceof ApiError ? error.fieldErrors : {}),
  })

  // A problem that belongs to no box (e.g. the person has left) shows above the buttons.
  const error = save.error
  const aboutABox = error instanceof ApiError && ('full_name' in error.fieldErrors || 'email' in error.fieldErrors)
  const otherProblem =
    error && !aboutABox
      ? error instanceof ApiError && error.messages.length > 0
        ? error.messages.join('. ')
        : 'Please try again in a moment.'
      : null

  return (
    <Stack gap="md" pt="xs">
      <TextInput
        label="Full name"
        value={name}
        onChange={(event) => {
          setName(event.currentTarget.value)
          setServerErrors(({ full_name: _gone, ...rest }) => rest)
        }}
        error={nameError}
        maxLength={MAX_NAME + 20}
        data-autofocus
      />
      <TextInput
        label="Email"
        description="Each person needs their own email"
        inputWrapperOrder={['label', 'input', 'description', 'error']}
        value={email}
        onChange={(event) => {
          setEmail(event.currentTarget.value)
          setServerErrors(({ email: _gone, ...rest }) => rest)
        }}
        error={emailError}
      />

      <Paper radius="md" p="md" bg="gray.0">
        <Text size="sm" fw={600}>
          Not changed here
        </Text>
        <Text size="sm" c="dimmed">
          Country: a new country means new pay, so it stays as it is.
          <br />
          Job title, pay and employment type: through Record pay change.
          <br />
          Code and joining date: fixed.
        </Text>
      </Paper>

      {otherProblem && (
        <Alert color="red" title="Couldn't save the changes">
          {otherProblem}
        </Alert>
      )}

      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={onDone} disabled={save.isPending}>
          Cancel
        </Button>
        <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!changed || !!nameError || !!emailError}>
          Save changes
        </Button>
      </Group>
    </Stack>
  )
}

function savedMessage(before: Employee, after: Employee) {
  const nameChanged = before.full_name !== after.full_name
  const emailChanged = before.email !== after.email
  const what = nameChanged && emailChanged ? 'name and email are' : nameChanged ? 'name is' : 'email is'
  return `${after.full_name}'s ${what} updated.`
}
