import { Alert, Button, Group, MultiSelect, Paper, Select, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'

import type { Country, ExceptionLine, RaiseRulesPage, RuleSet } from '../../api/raiseRules'
import type { ExceptionDraft } from './ruleSet'
import {
  andList,
  clashes,
  diff,
  emptyException,
  evaluate,
  extrasWithoutRaise,
  fromDraft,
  needsPromotion,
  employeesLabel,
  summarize,
  takenPairs,
  toDraft,
} from './ruleSet'
import { Dot, MoneyInput, PercentInput } from './DefaultRow'
import classes from './DefaultRow.module.css'
import { OpenCloseButton } from './OpenCloseButton'
import { WillGet } from './WillGet'

type Lists = Pick<RaiseRulesPage, 'rating_levels' | 'countries' | 'departments'>

type Props = {
  // The country whose tab this is; its lists hold only that country.
  country: Country
  lists: Lists
  people: Map<string, number>
  // The country's rules as they stand on screen, before this exception.
  set: RuleSet
  // The exception being changed, or null for a new one.
  editing: number | null
  onSave: (line: ExceptionLine) => void
  onCancel: () => void
}

// Write an exception by picking each part, as one sentence like the
// default; see what it would change before adding it. Closed
// until + opens it; × closes it and clears it (and stops an edit).
// Changing an override opens it straight away. The country is the tab's,
// so variable pay and RSUs are always there, in its money.
export function ExceptionComposer({ country, lists, people, set, editing, onSave, onCancel }: Props) {
  const empty = { ...emptyException, country_ids: [country.id] }
  const [draft, setDraft] = useState<ExceptionDraft>(() =>
    editing === null ? empty : toDraft(set.exceptions[editing]),
  )
  const [opened, setOpened] = useState(editing !== null)
  const update = (patch: Partial<ExceptionDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const { line } = fromDraft(draft, lists)
  const promo = needsPromotion(draft, lists)
  const before = evaluate(set, lists)
  const without = editing === null ? set.exceptions : set.exceptions.filter((_, i) => i !== editing)
  const at = editing ?? without.length
  const after = line ? evaluate({ ...set, exceptions: [...without.slice(0, at), line, ...without.slice(at)] }, lists) : null
  // What the picked people get without this override, and with it.
  const was = summarize(evaluate({ ...set, exceptions: without }, lists), draft, lists)
  const now = after ? summarize(after, draft, lists) : was
  // RSUs or variable pay where the raise is 0%: refused.
  const noRaise = after ? extrasWithoutRaise(after, lists) : []
  const change = after && !noRaise.length ? diff(before, after, people) : null
  const num = (v: string | number) => (v === '' ? '' : Number(v))
  const idList = (ids: number[]) => ids.map(String)
  const toIds = (values: string[]) => values.map(Number)
  const options = <T extends { id: number }>(list: T[], label: (x: T) => string) =>
    list.map((x) => ({ value: String(x.id), label: label(x) }))

  // A department another override for this rating already names can't be
  // picked again: greyed out, with the override that has it. A clash left
  // at "every department" shows in red below instead.
  const taken = takenPairs(set.exceptions, draft.rating_level_ids[0], editing)
  const clash = clashes(draft, taken)
  const departments = lists.departments.map((d) => {
    const by = draft.department_ids.includes(d.id) ? undefined : taken.get(`${country.id}-${d.id}`)
    return by === undefined
      ? { value: String(d.id), label: d.name }
      : { value: String(d.id), label: `${d.name} · in override ${by + 1}`, disabled: true }
  })
  const nameOf = (key: string) =>
    lists.departments.find((d) => d.id === Number(key.split('-')[1]))?.name ?? 'every department'

  const save = () => {
    if (!line || !change?.any || clash.length) return
    onSave(line)
    setDraft(empty)
    setOpened(false)
  }
  const close = () => {
    setDraft(empty)
    setOpened(false)
    onCancel()
  }
  const title = editing === null ? 'Add a rule override' : `Change override ${editing + 1}`

  return (
    <Paper withBorder radius="md" px="lg" py={opened ? 'lg' : 'sm'} bg="gray.0">
      <Group justify="space-between" wrap="nowrap">
        <Title order={3} fz={18}>
          {title}
        </Title>
        <OpenCloseButton
          open={opened}
          label={opened ? `Close: ${title}` : `Open: ${title}`}
          onClick={opened ? close : () => setOpened(true)}
        />
      </Group>
      {opened && (
      <Stack gap="md" mt="md">
        {/* The same sentence as the default: who, then what they get. */}
        <Stack gap="sm">
          {draft.rating_level_ids.length > 0 && <WillGet who={draft} was={was} now={now} lists={lists} />}
          <Group gap={10} className={classes.sentence}>
            <span>Everyone rated</span>
            {/* One rating per override; departments can be several. */}
            <Select
              aria-label="Rating"
              placeholder="pick a rating"
              w={230}
              data={options(lists.rating_levels, (l) => `${l.score} · ${l.label}`)}
              value={draft.rating_level_ids.length ? String(draft.rating_level_ids[0]) : null}
              onChange={(v) => update({ rating_level_ids: v ? [Number(v)] : [] })}
            />
            <span>in</span>
            <MultiSelect
              aria-label="Departments"
              placeholder="every department"
              w={230}
              data={departments}
              value={idList(draft.department_ids)}
              onChange={(v) => update({ department_ids: toIds(v) })}
              clearable
            />
          </Group>
          <Group gap={10} className={classes.sentence}>
            <span>gets</span>
            <PercentInput label="Raise" placeholder="keep" value={draft.raise} onChange={(v) => update({ raise: num(v) })} bold />
            <span>raise</span>
            <Dot />
            <span className={classes.promo}>
              {promo ? (
                <>
                  <PercentInput label="Promotion adds" prefix="+" placeholder="keep" value={draft.promo} onChange={(v) => update({ promo: num(v) })} />
                  <span>more if promoted</span>
                </>
              ) : (
                <Text component="span" size="sm" c="dimmed">
                  {draft.rating_level_ids.length ? 'no promotion at this rating' : 'promotion: pick a rating first'}
                </Text>
              )}
            </span>
            <Dot />
            <MoneyInput
              label="Variable pay"
              placeholder="keep"
              currency={country.currency}
              value={draft.pay}
              onChange={(v) => update({ pay: num(v) })}
            />
            <span>variable pay</span>
            <Dot />
            <MoneyInput label="RSUs" placeholder="keep" currency={country.currency} value={draft.rsu} onChange={(v) => update({ rsu: num(v) })} />
            <span>more RSUs</span>
          </Group>
        </Stack>

        {/* Nothing to say until the override is complete: the sentence above shows it. */}
        {clash.length > 0 ? (
          <Text size="sm" c="red.7" data-testid="impact">
            Override {clash[0].override + 1} already has rating{' '}
            {lists.rating_levels.find((l) => l.id === draft.rating_level_ids[0])?.score} in{' '}
            {andList(clash.map((c) => nameOf(c.key)))}: change that override instead
          </Text>
        ) : change === null ? (
          noRaise.length > 0 && (
            <Text size="sm" c="red.7" data-testid="impact">
              Rating {andList(noRaise.map(String))} gets no raise, so it can't get RSUs or variable pay
            </Text>
          )
        ) : !change.any ? (
          <Alert color="yellow" variant="light" data-testid="impact" title="Same as now: nothing would change">
            Not needed.
          </Alert>
        ) : (
          <Text size="sm" data-testid="impact">
            Changes the rules for <b>{employeesLabel(change.people)}</b>
          </Text>
        )}

        <Group gap="sm">
          <Button onClick={save} disabled={!change?.any || clash.length > 0}>
            {editing === null ? '+ Add rule override' : `Save override ${editing + 1}`}
          </Button>
        </Group>
      </Stack>
      )}
    </Paper>
  )
}
