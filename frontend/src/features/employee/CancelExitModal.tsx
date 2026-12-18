import { Alert, Button, Group, Modal, Paper, Stack, Text, Textarea } from '@mantine/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { cancelExit } from '../../api/cancelExit'
import { ApiError } from '../../api/client'
import type { ExitDetails } from '../../api/employeeDetails'
import type { Employee } from '../../api/employees'
import { formatDate } from '../../lib/format'
import { showExitCancelled } from './exitNotices'

type Props = { employee: Employee; exit: ExitDetails; opened: boolean; onClose: () => void }

// The yes/no pop-up for cancelling an exit (e.g. a resignation withdrawn).
export function CancelExitModal({ employee, exit, opened, onClose }: Props) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size={460}
      radius="md"
      padding={24}
      centered
      title={
        <div>
          <Text fw={700} size="lg">
            Cancel {employee.full_name}&apos;s exit?
          </Text>
          <Text size="sm" c="dimmed">
            Possible while on notice, up to the last working day
          </Text>
        </div>
      }
      styles={{ header: { alignItems: 'flex-start' } }}
    >
      {opened && <CancelForm employee={employee} exit={exit} onDone={onClose} />}
    </Modal>
  )
}

function CancelForm({ employee, exit, onDone }: { employee: Employee; exit: ExitDetails; onDone: () => void }) {
  const [note, setNote] = useState('')
  const queryClient = useQueryClient()
  const firstName = employee.full_name.trim().split(/\s+/)[0]

  const save = useMutation({
    mutationFn: () => cancelExit(employee.id, note.trim()),
    onSuccess: async ({ employee: saved }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['employee', employee.id] }),
        queryClient.invalidateQueries({ queryKey: ['employees'] }),
      ])
      onDone()
      showExitCancelled(saved)
    },
  })

  return (
    <Stack gap="md" pt="xs">
      <Paper withBorder radius="md" p="md">
        <Stack gap="sm">
          <Fact label="Employee" value={`${employee.full_name} · ${employee.code}`} />
          <Fact label="Last working day" value={formatDate(exit.last_working_day)} />
          <Fact label="Exit recorded by" value={`${exit.recorded_by}, ${formatDate(exit.recorded_on)}`} />
        </Stack>
      </Paper>

      <Textarea
        label={
          <>
            Why{' '}
            <Text span size="sm" c="dimmed" fw={400}>
              (optional)
            </Text>
          </>
        }
        placeholder="e.g. Resignation withdrawn"
        value={note}
        onChange={(event) => setNote(event.currentTarget.value)}
        maxLength={500}
        autosize
        minRows={2}
      />

      <Paper radius="md" p="md" bg="green.0">
        <Text size="sm">
          {firstName} goes back to Active, and pay changes are allowed again. The cancelled exit stays in the record,
          with who cancelled it and when.
        </Text>
      </Paper>

      {save.error && (
        <Alert color="red" title="Couldn't cancel the exit">
          {save.error instanceof ApiError && save.error.messages.length > 0
            ? save.error.messages.join('. ')
            : 'Please try again in a moment.'}
        </Alert>
      )}

      <Group justify="flex-end" gap="xs">
        {/* The safe answer has focus, so Enter never cancels an exit by accident. */}
        <Button variant="default" onClick={onDone} disabled={save.isPending} data-autofocus>
          No, keep the exit
        </Button>
        <Button onClick={() => save.mutate()} loading={save.isPending}>
          Yes, cancel exit
        </Button>
      </Group>
    </Stack>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Group justify="space-between" align="flex-start" gap="md" wrap="nowrap">
      <Text size="sm" c="dimmed" style={{ flexShrink: 0 }}>
        {label}
      </Text>
      <Text size="sm" fw={600} ta="right">
        {value}
      </Text>
    </Group>
  )
}
