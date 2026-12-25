import { Alert, Button, Group, MultiSelect, Paper, Select, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'

import type { ExceptionLine, RaiseRulesPage, RuleSet } from '../../api/raiseRules'
import type { ExceptionDraft } from './ruleSet'
import {
  andList,
  diff,
  emptyException,
  evaluate,
  extrasWithoutRaise,
  fromDraft,
  needsPromotion,
  oneCountry,
  peopleLabel,
  summarize,
  toDraft,
} from './ruleSet'
import { Dot, MoneyInput, PercentInput } from './DefaultRow'
import classes from './DefaultRow.module.css'
import { OpenCloseButton } from './OpenCloseButton'
import { WillGet } from './WillGet'

type Lists = Pick<RaiseRulesPage, 'rating_levels' | 'countries' | 'departments'>

type Props = {
  lists: Lists
  people: Map<string, number>
  // The rule set as it stands on screen, before this exception.
  set: RuleSet
  // The exception being changed, or null for a new one.
  editing: number | null
  onSave: (line: ExceptionLine) => void
  onCancel: () => void
}

// Write an exception by picking each part, as one sentence like the
// default; see what it would change before adding it. Closed
// until + opens it; × closes it and clears it (and stops an edit).
// Changing an override opens it straight away.
export function ExceptionComposer({ lists, people, set, editing, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState<ExceptionDraft>(() =>
    editing === null ? emptyException : toDraft(set.exceptions[editing]),
  )
  const [opened, setOpened] = useState(editing !== null)
  const update = (patch: Partial<ExceptionDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const { line, missing: notReady } = fromDraft(draft, lists)
  const promo = needsPromotion(draft, lists)
  const country = oneCountry(draft, lists)
  const before = evaluate(set, lists)
  const without = editing === null ? set.exceptions : set.exceptions.filter((_, i) => i !== editing)
  const at = editing ?? without.length
  const after = line ? evaluate({ ...set, exceptions: [...without.slice(0, at), line, ...without.slice(at)] }, lists) : null
  // What the picked people get without this override, and with it.
  const was = summarize(evaluate({ ...set, exceptions: without }, lists), draft, lists)
  const now = after ? summarize(after, draft, lists) : was
  // RSUs or variable pay where the raise is 0%: refused.
  const noRaise = after ? extrasWithoutRaise(after, lists) : []
  const missing = noRaise.length
    ? `Rating ${andList(noRaise.map(String))} gets no raise, so it can't get RSUs or variable pay`
    : notReady
  const change = after && !noRaise.length ? diff(before, after, people) : null
  const num = (v: string | number) => (v === '' ? '' : Number(v))
  const idList = (ids: number[]) => ids.map(String)
  const toIds = (values: string[]) => values.map(Number)
  const options = <T extends { id: number }>(list: T[], label: (x: T) => string) =>
    list.map((x) => ({ value: String(x.id), label: label(x) }))

  const save = () => {
    if (!line || !change?.any) return
    onSave(line)
    setDraft(emptyException)
    setOpened(false)
  }
  const close = () => {
    setDraft(emptyException)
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
            {/* One rating per override; countries and departments can be several. */}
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
              aria-label="Countries"
              placeholder="every country"
              w={230}
              data={options(lists.countries, (c) => c.name)}
              value={idList(draft.country_ids)}
              onChange={(v) => update({ country_ids: toIds(v) })}
              clearable
            />
            <span>and</span>
            <MultiSelect
              aria-label="Departments"
              placeholder="every department"
              w={230}
              data={options(lists.departments, (d) => d.name)}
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
            {country ? (
              <MoneyInput
                label="Variable pay"
                placeholder="keep"
                currency={country.currency}
                value={draft.pay}
                onChange={(v) => update({ pay: num(v) })}
              />
            ) : (
              // Grey while no country is picked; red once two or more are: variable pay can't apply.
              <Text
                component="span"
                size="sm"
                c={draft.country_ids.length > 1 ? 'red.7' : 'dimmed'}
                fw={draft.country_ids.length > 1 ? 600 : undefined}
                data-testid="pay-needs-country"
                data-warn={draft.country_ids.length > 1}
              >
                variable pay: pick one country
              </Text>
            )}
            {country && <span>variable pay</span>}
            <Dot />
            <span>RSUs</span>
            <PercentInput label="RSUs" placeholder="keep" value={draft.rsu} onChange={(v) => update({ rsu: num(v) })} />
            <Text component="span" size="sm" c="dimmed">
              of the yearly salary
            </Text>
          </Group>
          <Text size="xs" c="dimmed">
            An empty box keeps what the rules above give · grey = stays the same · purple = changed by this rule · crossed out = what it replaces
          </Text>
        </Stack>

        {change === null ? (
          <Text size="sm" c="dimmed" data-testid="impact">
            {missing}
          </Text>
        ) : !change.any ? (
          <Alert color="yellow" variant="light" data-testid="impact" title="Same as now: nothing would change">
            Not needed.
          </Alert>
        ) : (
          <Text size="sm" data-testid="impact">
            Changes the rules for <b>{peopleLabel(change.people)}</b>
          </Text>
        )}

        <Group gap="sm">
          <Button onClick={save} disabled={!change?.any}>
            {editing === null ? '+ Add rule override' : `Save override ${editing + 1}`}
          </Button>
        </Group>
      </Stack>
      )}
    </Paper>
  )
}
