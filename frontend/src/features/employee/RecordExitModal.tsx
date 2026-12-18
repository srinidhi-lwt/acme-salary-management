import { Alert, Button, Checkbox, Group, Modal, Paper, Stack, Text, Textarea } from '@mantine/core'
import { DatePicker } from '@mantine/dates'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { Employee } from '../../api/employees'
import { recordExit } from '../../api/recordExit'
import { formatDate } from '../../lib/format'
import { exitOutcome, exitWindow, NOTICE_DAYS, suggestedLastDay, toIsoDate } from './exitRules'

type Props = { employee: Employee; opened: boolean; onClose: () => void }

export function RecordExitModal({ employee, opened, onClose }: Props) {
  return (
    <Modal opened={opened} onClose={onClose} title={`Record ${employee.full_name}'s exit`} size={480} radius="md">
      {/* Mounted only while open, so the form starts afresh each time. */}
      {opened && <ExitForm employee={employee} onDone={onClose} />}
    </Modal>
  )
}

function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function ExitForm({ employee, onDone }: { employee: Employee; onDone: () => void }) {
  const [today] = useState(startOfToday)
  const [immediate, setImmediate] = useState(false)
  const [lastDay, setLastDay] = useState(() => suggestedLastDay(today, false))
  const [shownMonth, setShownMonth] = useState(lastDay)
  const [note, setNote] = useState('')
  const queryClient = useQueryClient()

  const allowed = exitWindow(today, immediate)
  const outcome = exitOutcome(employee.full_name, lastDay, today)

  const save = useMutation({
    mutationFn: () => recordExit(employee.id, { last_working_day: lastDay, immediate, note: note.trim() }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['employee', employee.id] }),
        queryClient.invalidateQueries({ queryKey: ['employees'] }),
      ])
      onDone()
    },
  })

  function toggleImmediate(on: boolean) {
    const day = suggestedLastDay(today, on)
    setImmediate(on)
    setLastDay(day)
    setShownMonth(day)
  }

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        Notice period is {NOTICE_DAYS} days
      </Text>

      <Paper withBorder radius="md" p="sm" bg={immediate ? 'grape.0' : undefined}>
        <Checkbox
          checked={immediate}
          onChange={(event) => toggleImmediate(event.currentTarget.checked)}
          label="Let go, or contract ended"
          description="Leaves right away: last working day becomes today. You can also pick up to 10 days back."
          styles={{ label: { fontWeight: 600 } }}
        />
      </Paper>

      <div>
        <Text size="sm" fw={600}>
          Last working day
        </Text>
        <Text size="lg" fw={600} aria-live="polite" data-testid="last-working-day">
          {formatDate(lastDay)}
        </Text>
        <Text size="xs" c="dimmed">
          {immediate
            ? `Any day from ${formatDate(toIsoDate(allowed.first))} to ${formatDate(toIsoDate(allowed.last))}`
            : `Any day from today to ${formatDate(toIsoDate(allowed.last))} (${NOTICE_DAYS} days)`}
        </Text>
        <Paper withBorder radius="md" p="xs" mt="xs" style={{ alignSelf: 'flex-start', display: 'inline-block' }}>
          <DatePicker
            value={lastDay}
            onChange={(day) => day && setLastDay(day)}
            date={shownMonth}
            onDateChange={setShownMonth}
            minDate={allowed.first}
            maxDate={allowed.last}
            firstDayOfWeek={1}
            weekendDays={[]}
            highlightToday
          />
        </Paper>
      </div>

      <Textarea
        label="Note"
        description="Optional"
        placeholder="e.g. Resigned to move abroad"
        value={note}
        onChange={(event) => setNote(event.currentTarget.value)}
        maxLength={500}
        autosize
        minRows={2}
      />

      <Paper radius="md" p="sm" bg={outcome.leaving ? 'orange.0' : 'red.0'}>
        <Text size="sm">{outcome.text}</Text>
      </Paper>

      {save.error && (
        <Alert color="red" title="Couldn't record the exit">
          {save.error instanceof ApiError && save.error.messages.length > 0
            ? save.error.messages.join('. ')
            : 'Please try again in a moment.'}
        </Alert>
      )}

      <Group justify="space-between" wrap="nowrap">
        <Text size="xs" c="dimmed">
          Saved under your name, for the audit trail
        </Text>
        <Group gap="xs" wrap="nowrap">
          <Button variant="default" onClick={onDone} disabled={save.isPending}>
            Cancel
          </Button>
          <Button color="red" onClick={() => save.mutate()} loading={save.isPending}>
            Record exit
          </Button>
        </Group>
      </Group>
    </Stack>
  )
}
