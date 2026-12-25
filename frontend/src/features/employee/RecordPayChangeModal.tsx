import {
  Alert,
  Button,
  Group,
  Modal,
  NumberInput,
  Paper,
  Radio,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { ChangeReason, PayChangeOptions } from '../../api/employeeDetails'
import type { Employee } from '../../api/employees'
import { recordPayChange } from '../../api/recordPayChange'
import { formatDate, formatMoney } from '../../lib/format'
import { formatPercent } from './payHistory'
import {
  changePercent,
  currentMonth,
  monthLabel,
  MONTHS_AHEAD,
  MONTHS_BACK,
  payProblem,
  payRange,
  QUICK_PICKS,
  RECENT_RAISES,
  quickPick,
  REASON_TEXT,
} from './payChangeRules'

type Props = {
  employee: Employee
  options: PayChangeOptions
  opened: boolean
  onClose: () => void
}

// Records a pay change: one new line in the pay history, from the 1st of a
// month, within 30% of the latest pay. A month ahead makes it upcoming:
// today's pay stays as it is until then. Saved lines are never edited.
export function RecordPayChangeModal({ employee, options, opened, onClose }: Props) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size={580}
      radius="md"
      padding={24}
      title={
        <div>
          <Text fw={700} size="lg">
            Record {employee.full_name}&apos;s pay change
          </Text>
          <Text size="sm" c="dimmed">
            Adds a new line to the pay history
          </Text>
        </div>
      }
      styles={{ header: { alignItems: 'flex-start' } }}
    >
      {opened && <PayChangeForm employee={employee} options={options} onDone={onClose} />}
    </Modal>
  )
}

function PayChangeForm({ employee, options, onDone }: Omit<Props, 'opened' | 'onClose'> & { onDone: () => void }) {
  // The pay a change follows: the latest line, which may be upcoming.
  const { base } = options
  const current = base.annual_salary
  const currency = employee.currency ?? 'USD'
  const percent = options.max_change_percent
  const money = (value: number) => formatMoney(value, currency)

  const [reason, setReason] = useState<ChangeReason>(options.reasons[0])
  // This month by default; the newest month offered if this one isn't.
  const [month, setMonth] = useState<string | null>(() =>
    options.months.includes(currentMonth()) ? currentMonth() : (options.months[0] ?? null),
  )
  const [amount, setAmount] = useState<number | null>(null)
  const [titleId, setTitleId] = useState(String(options.current_job_title_id))
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const queryClient = useQueryClient()

  const titles = reason === 'promotion' ? options.promotion_titles : options.correction_titles
  const titleChanged = Number(titleId) !== options.current_job_title_id
  const isCorrection = reason === 'correction'
  // Raises in the 12 months before the month picked use up part of the 30%.
  const most = month ? options.highest_by_month[month] : undefined
  const [lowest, highest] = payRange(current, reason, percent, most)
  const [thisMonth] = useState(currentMonth)
  const isAhead = (value: string | null) => value !== null && value > thisMonth

  const amountProblem = amount !== null || tried ? payProblem({ amount, current, currency, reason, percent, titleChanged, most }) : null
  const noteProblem = isCorrection && !note.trim() && tried ? 'A note is needed for a correction: what was wrong, or why pay changes' : null
  const titleProblem = reason === 'promotion' && titles.length === 0 ? `There is no higher title in ${employee.department}` : null
  const ready =
    month !== null &&
    !payProblem({ amount, current, currency, reason, percent, titleChanged, most }) &&
    !(isCorrection && !note.trim()) &&
    !titleProblem

  function pickReason(next: ChangeReason) {
    setReason(next)
    setAmount(null)
    setTried(false)
    setTitleId(String(next === 'promotion' ? (options.promotion_titles[0]?.id ?? '') : options.current_job_title_id))
  }

  const save = useMutation({
    mutationFn: () =>
      recordPayChange(employee.id, {
        reason,
        added_on: month!,
        annual_salary: amount!,
        job_title_id: Number(titleId),
        note: note.trim(),
      }),
    onSuccess: async ({ employee: saved }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['employee', employee.id] }),
        queryClient.invalidateQueries({ queryKey: ['employees'] }),
      ])
      onDone()
      const newPay = saved.annual_salary ?? amount!
      notifications.show({
        color: 'green',
        title: 'Pay change recorded',
        message:
          `${saved.full_name}: ${money(current)} → ${money(newPay)} (${formatPercent(changePercent(current, newPay))}), from ${formatDate(month!)}` +
          (isAhead(month) ? '. Upcoming: today\'s pay stays as it is until then.' : '.'),
      })
    },
  })

  const serverErrors = save.error instanceof ApiError ? save.error.fieldErrors : {}
  const fieldError = (key: string) => (save.isError ? serverErrors[key]?.[0] : undefined)
  const otherProblem =
    save.isError && !['annual_salary', 'added_on', 'job_title', 'note', 'reason'].some((key) => serverErrors[key])
      ? save.error instanceof ApiError && save.error.messages.length > 0
        ? save.error.messages.join('. ')
        : 'Please try again in a moment.'
      : null

  return (
    <Stack gap="md" pt="xs">
      {base.upcoming && (
        <Alert color="orange" variant="light" title={`A change from ${formatDate(base.added_on)} is coming up`}>
          Only a correction to it can be recorded now, from the same month. Other changes can follow once it starts.
        </Alert>
      )}
      <Radio.Group label="Reason" value={reason} onChange={(value) => pickReason(value as ChangeReason)} error={fieldError('reason')}>
        <SimpleGrid cols={options.reasons.length} spacing="xs" mt={6}>
          {options.reasons.map((value) => (
            <Radio.Card
              key={value}
              value={value}
              radius="md"
              p="sm"
              withBorder
              style={
                value === reason
                  ? {
                      borderColor: 'var(--mantine-primary-color-filled)',
                      boxShadow: 'inset 0 0 0 1px var(--mantine-primary-color-filled)',
                      background: 'var(--mantine-primary-color-light)',
                    }
                  : undefined
              }
            >
              <Text fw={600} size="sm">
                {REASON_TEXT[value].label}
              </Text>
              <Text size="xs" c="dimmed" mt={2}>
                {REASON_TEXT[value].hint}
              </Text>
            </Radio.Card>
          ))}
        </SimpleGrid>
      </Radio.Group>

      <SimpleGrid cols={2} spacing="md">
        <Select
          label="Applies from"
          description={
            isAhead(month)
              ? `Upcoming: today's pay stays as it is until ${formatDate(month!)}`
              : `From the 1st · ${MONTHS_BACK} back to ${MONTHS_AHEAD} ahead`
          }
          inputWrapperOrder={['label', 'input', 'description', 'error']}
          data={options.months.map((value) => ({ value, label: monthLabel(value) + (isAhead(value) ? ' · upcoming' : '') }))}
          value={month}
          onChange={setMonth}
          allowDeselect={false}
          error={fieldError('added_on')}
        />
        {reason === 'annual_raise' ? (
          <TextInput
            label="Job title"
            value={base.job_title}
            readOnly
            description="Stays the same for an annual raise"
            inputWrapperOrder={['label', 'input', 'description', 'error']}
          />
        ) : (
          <Select
            label="Job title"
            description={reason === 'promotion' ? `Only higher titles in ${employee.department}` : 'Change only if the title was wrong'}
            inputWrapperOrder={['label', 'input', 'description', 'error']}
            data={titles.map((t) => ({ value: String(t.id), label: t.title }))}
            value={titles.length > 0 ? titleId : null}
            onChange={(value) => value && setTitleId(value)}
            allowDeselect={false}
            error={titleProblem ?? fieldError('job_title')}
          />
        )}
      </SimpleGrid>

      <Paper radius="md" p="md" bg="gray.0">
        <Group justify="space-between" align="center" wrap="nowrap">
          <div>
            <Text size="sm" c="dimmed">
              {base.upcoming ? 'Upcoming yearly salary' : 'Current yearly salary'}
            </Text>
            <Text fw={700} size="xl" data-testid="current-pay">
              {money(current)}
            </Text>
          </div>
          <Text size="sm" c="dimmed" ta="right">
            {base.job_title}
            <br />
            {base.upcoming ? 'from' : 'since'} {formatDate(base.added_on)}
          </Text>
        </Group>
      </Paper>

      <Stack gap={6}>
        <NumberInput
          label={`New yearly salary (${currency})`}
          value={amount ?? ''}
          onChange={(value) => setAmount(typeof value === 'number' ? value : null)}
          allowDecimal={false}
          allowNegative={false}
          thousandSeparator=","
          thousandsGroupStyle={currency === 'INR' ? 'lakh' : 'thousand'}
          hideControls
          error={amountProblem ?? fieldError('annual_salary')}
          data-autofocus
        />
        {amount && !amountProblem && (
          <Text size="sm" data-testid="pay-change-line">
            {money(current)} → {money(amount)} · {formatPercent(changePercent(current, amount))}
          </Text>
        )}
        <Group gap="xs">
          {!isCorrection && (
            <>
              <Text size="sm" c="dimmed">
                Quick pick:
              </Text>
              {QUICK_PICKS.map((pick) => (
                <Button key={pick} size="compact-sm" variant="light" radius="xl" disabled={quickPick(current, pick) > highest} onClick={() => setAmount(quickPick(current, pick))}>
                  +{pick}%
                </Button>
              ))}
            </>
          )}
          <Text size="xs" c="dimmed">
            {isCorrection
              ? `Allowed: ${money(lowest)} to ${money(highest)}`
              : highest <= current
                ? `No raise can start then: ${RECENT_RAISES} ${percent}%`
                : highest < quickPick(current, percent)
                  ? `Up to ${money(highest)}: ${RECENT_RAISES} ${percent}%`
                  : `Up to ${money(highest)} (+${percent}%)`}
          </Text>
        </Group>
      </Stack>

      <Textarea
        label={
          <>
            Note{' '}
            <Text span size="sm" c="dimmed" fw={400}>
              {isCorrection ? '(needed)' : '(optional)'}
            </Text>
          </>
        }
        placeholder={isCorrection ? 'What was wrong, or why pay changes' : 'e.g. Strong year'}
        value={note}
        onChange={(event) => setNote(event.currentTarget.value)}
        error={noteProblem ?? fieldError('note')}
        maxLength={500}
        autosize
        minRows={2}
      />

      {otherProblem && (
        <Alert color="red" title="Couldn't record the pay change">
          {otherProblem}
        </Alert>
      )}

      <Group justify="space-between" gap="xs">
        <Text size="xs" c="dimmed">
          Saved lines can&apos;t be edited, only corrected
        </Text>
        <Group gap="xs">
          <Button variant="default" onClick={onDone} disabled={save.isPending}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setTried(true)
              if (ready) save.mutate()
            }}
            loading={save.isPending}
            disabled={month === null || !!titleProblem}
          >
            Save changes
          </Button>
        </Group>
      </Group>
    </Stack>
  )
}
