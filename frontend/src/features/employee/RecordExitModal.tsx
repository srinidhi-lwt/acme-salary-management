import { Alert, Button, Checkbox, Group, Modal, Paper, Stack, Text, Textarea } from '@mantine/core'
import { DatePicker } from '@mantine/dates'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { Employee } from '../../api/employees'
import { recordExit } from '../../api/recordExit'
import { formatDate } from '../../lib/format'
import { showExitRecorded } from './exitNotices'
import { exitOutcome, exitWindow, NOTICE_DAYS, suggestedLastDay, toIsoDate } from './exitRules'

type Props = { employee: Employee; opened: boolean; onClose: () => void }

export function RecordExitModal({ employee, opened, onClose }: Props) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size={520}
      radius="md"
      padding={24}
      title={
        <div>
          <Text fw={700} size="lg">
            Record {employee.full_name}&apos;s exit
          </Text>
          <Text size="sm" c="dimmed">
            Notice period is {NOTICE_DAYS} days
          </Text>
        </div>
      }
      styles={{ header: { alignItems: 'flex-start' } }}
    >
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
  // Recording an exit stops pay changes and has no undo, so it is checked
  // once more in a yes/no pop-up before it is sent.
  const [confirming, setConfirming] = useState(false)
  const queryClient = useQueryClient()

  const allowed = exitWindow(today, immediate)
  const outcome = exitOutcome(employee.full_name, lastDay, today)

  const save = useMutation({
    mutationFn: () => recordExit(employee.id, { last_working_day: lastDay, immediate, note: note.trim() }),
    onSuccess: async ({ employee: saved }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['employee', employee.id] }),
        queryClient.invalidateQueries({ queryKey: ['employees'] }),
      ])
      onDone()
      showExitRecorded(saved)
    },
    // Back to the form, where the error is shown.
    onError: () => setConfirming(false),
  })

  function toggleImmediate(on: boolean) {
    const day = suggestedLastDay(today, on)
    setImmediate(on)
    setLastDay(day)
    setShownMonth(day)
  }

  return (
    <Stack gap="lg" pt="xs">
      <Paper withBorder radius="md" p="md" bg={immediate ? 'grape.0' : undefined}>
        <Checkbox
          checked={immediate}
          onChange={(event) => toggleImmediate(event.currentTarget.checked)}
          label="Let go, or contract ended"
          description="Leaves right away: last working day becomes today. You can pick up to 1 week back or ahead."
          styles={{ label: { fontWeight: 600 } }}
        />
      </Paper>

      <Stack gap={4}>
        <Text size="sm" fw={600}>
          Last working day
        </Text>
        <Text size="xl" fw={700} aria-live="polite" data-testid="last-working-day">
          {formatDate(lastDay)}
        </Text>
        <Text size="xs" c="dimmed">
          {immediate
            ? `Any day from ${formatDate(toIsoDate(allowed.first))} to ${formatDate(toIsoDate(allowed.last))} (1 week either side)`
            : `Any day from today to ${formatDate(toIsoDate(allowed.last))} (${NOTICE_DAYS} days)`}
        </Text>
        <Paper withBorder radius="md" p="md" mt="xs" style={{ display: 'flex', justifyContent: 'center' }}>
          <DatePicker
            size="md"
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
      </Stack>

      <Textarea
        label={
          <>
            Note{' '}
            <Text span size="sm" c="dimmed" fw={400}>
              (optional)
            </Text>
          </>
        }
        placeholder="e.g. Resigned to move abroad, or contract ended early"
        value={note}
        onChange={(event) => setNote(event.currentTarget.value)}
        maxLength={500}
        autosize
        minRows={2}
      />

      <Paper radius="md" p="md" bg={outcome.onNotice ? 'orange.0' : 'red.0'}>
        <Text size="sm">{outcome.text}</Text>
      </Paper>

      {save.error && (
        <Alert color="red" title="Couldn't record the exit">
          {save.error instanceof ApiError && save.error.messages.length > 0
            ? save.error.messages.join('. ')
            : 'Please try again in a moment.'}
        </Alert>
      )}

      <Group
        justify="space-between"
        wrap="nowrap"
        pt="md"
        style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}
      >
        <Text size="xs" c="dimmed">
          Recorded under your name
        </Text>
        <Group gap="xs" wrap="nowrap">
          <Button variant="default" onClick={onDone} disabled={save.isPending}>
            Cancel
          </Button>
          <Button color="red" onClick={() => setConfirming(true)}>
            Record exit
          </Button>
        </Group>
      </Group>

      <Modal
        opened={confirming}
        onClose={() => setConfirming(false)}
        title={<Text fw={700} size="lg">Record this exit?</Text>}
        size={440}
        radius="md"
        padding={24}
        zIndex={300}
        centered
        closeOnClickOutside={!save.isPending}
        withCloseButton={!save.isPending}
      >
        <Stack gap="md">
          <Paper withBorder radius="md" p="md">
            <Stack gap="sm">
              <Fact label="Employee" value={`${employee.full_name} · ${employee.code}`} />
              <Fact label="Last working day" value={formatDate(lastDay)} />
              <Fact label="Let go, or contract ended" value={immediate ? 'Yes' : 'No'} />
              <Fact label="Note" value={note.trim() ? `“${note.trim()}”` : 'No note'} />
            </Stack>
          </Paper>
          <Text size="sm" c="dimmed">
            Pay changes stop once this is recorded.
          </Text>
          <Group justify="flex-end" gap="xs">
            {/* The safe answer has focus, so Enter never records an exit by accident. */}
            <Button variant="default" onClick={() => setConfirming(false)} disabled={save.isPending} data-autofocus>
              No, go back
            </Button>
            <Button color="red" onClick={() => save.mutate()} loading={save.isPending}>
              Yes, record exit
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Group justify="space-between" align="flex-start" gap="md" wrap="nowrap">
      <Text size="sm" c="dimmed" style={{ flexShrink: 0 }}>
        {label}
      </Text>
      <Text size="sm" fw={600} ta="right" style={{ overflowWrap: 'anywhere' }}>
        {value}
      </Text>
    </Group>
  )
}
