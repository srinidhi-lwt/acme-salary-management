import { ActionIcon, Alert, Button, Group, MultiSelect, NumberInput, Paper, Stack, Text, TextInput, Title } from '@mantine/core'
import { useState } from 'react'

import type { ExceptionLine, RaiseRulesPage, RuleSet } from '../../api/raiseRules'
import type { ExceptionDraft } from './ruleSet'
import { diff, emptyException, evaluate, fromDraft, needsPromotion, parseException, peopleLabel, toDraft } from './ruleSet'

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

// Write an exception by typing it ("rating 9 in Germany gets 12% +5") or
// by picking each part; see what it would change before adding it. Closed
// until + opens it; × closes it and clears it (and stops an edit).
// Changing an override opens it straight away.
export function ExceptionComposer({ lists, people, set, editing, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState<ExceptionDraft>(() =>
    editing === null ? emptyException : toDraft(set.exceptions[editing]),
  )
  const [text, setText] = useState('')
  const [opened, setOpened] = useState(editing !== null)
  const update = (patch: Partial<ExceptionDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const { line, missing } = fromDraft(draft, lists)
  const promo = needsPromotion(draft, lists)
  const before = evaluate(set, lists)
  const without = editing === null ? set.exceptions : set.exceptions.filter((_, i) => i !== editing)
  const at = editing ?? without.length
  const change = line
    ? diff(before, evaluate({ ...set, exceptions: [...without.slice(0, at), line, ...without.slice(at)] }, lists), people)
    : null
  const idList = (ids: number[]) => ids.map(String)
  const toIds = (values: string[]) => values.map(Number)
  const options = <T extends { id: number }>(list: T[], label: (x: T) => string) =>
    list.map((x) => ({ value: String(x.id), label: label(x) }))

  const save = () => {
    if (!line || !change?.any) return
    onSave(line)
    setDraft(emptyException)
    setText('')
    setOpened(false)
  }
  const close = () => {
    setDraft(emptyException)
    setText('')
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
        <ActionIcon
          variant={opened ? 'subtle' : 'filled'}
          color={opened ? 'gray' : 'grape'}
          size="lg"
          radius="xl"
          onClick={opened ? close : () => setOpened(true)}
          aria-label={opened ? `Close: ${title}` : `Open: ${title}`}
          aria-expanded={opened}
        >
          <Text fz={22} lh={1} c="inherit">
            {opened ? '×' : '+'}
          </Text>
        </ActionIcon>
      </Group>
      {opened && (
      <Stack gap="md" mt="md">

        <TextInput
          label="Type it"
          placeholder="e.g. rating 9 and 10 in Germany and Sales gets 12% +5 bonus 10"
          description="Ratings (also “8 to 10”), countries, departments, the raise with %, + what a promotion adds, then bonus"
          value={text}
          onChange={(event) => {
            setText(event.currentTarget.value)
            setDraft(parseException(event.currentTarget.value, lists))
          }}
          onKeyDown={(event) => event.key === 'Enter' && save()}
        />

        <Text size="sm" c="dimmed">
          or pick each part
        </Text>

        <Group gap="sm" align="flex-end" wrap="wrap">
          <Text pb={8}>Everyone rated</Text>
          <MultiSelect
            aria-label="Ratings"
            placeholder="pick ratings"
            w={180}
            data={options(lists.rating_levels, (l) => `${l.score} · ${l.label}`)}
            value={idList(draft.rating_level_ids)}
            onChange={(v) => update({ rating_level_ids: toIds(v) })}
          />
          <Text pb={8}>in</Text>
          <MultiSelect
            aria-label="Countries"
            placeholder="every country"
            w={230}
            data={options(lists.countries, (c) => c.name)}
            value={idList(draft.country_ids)}
            onChange={(v) => update({ country_ids: toIds(v) })}
            clearable
          />
          <Text pb={8}>and</Text>
          <MultiSelect
            aria-label="Departments"
            placeholder="every department"
            w={230}
            data={options(lists.departments, (d) => d.name)}
            value={idList(draft.department_ids)}
            onChange={(v) => update({ department_ids: toIds(v) })}
            clearable
          />
          <Text pb={8}>gets</Text>
          <NumberInput
            aria-label="Raise"
            w={90}
            suffix="%"
            min={0}
            max={100}
            decimalScale={2}
            value={draft.raise}
            onChange={(v) => update({ raise: v === '' ? '' : Number(v) })}
          />
          {promo && (
            <>
              <Text pb={8}>plus</Text>
              <NumberInput
                aria-label="Promotion adds"
                w={90}
                suffix="%"
                min={0}
                max={100}
                decimalScale={2}
                value={draft.promo}
                onChange={(v) => update({ promo: v === '' ? '' : Number(v) })}
              />
              <Text pb={8}>if promoted</Text>
            </>
          )}
          <Text pb={8}>with</Text>
          <NumberInput
            aria-label="Bonus"
            w={90}
            suffix="%"
            placeholder="none"
            min={0}
            max={100}
            decimalScale={2}
            value={draft.bonus}
            onChange={(v) => update({ bonus: v === '' ? '' : Number(v) })}
          />
          <Text pb={8}>bonus</Text>
        </Group>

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
            Changes the rules for <b>{peopleLabel(change.people)}</b> rated · {change.changes.join(' · ')}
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
