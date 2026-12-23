import { Alert, Button, Group, MultiSelect, NumberInput, Paper, Stack, Text, TextInput, Title } from '@mantine/core'
import { useState } from 'react'

import type { ExceptionLine, RaiseRulesPage, RuleSet } from '../../api/raiseRules'
import { RsuInput } from './RsuInput'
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
// by picking each part; see what it would change before adding it.
export function ExceptionComposer({ lists, people, set, editing, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState<ExceptionDraft>(() =>
    editing === null ? emptyException : toDraft(set.exceptions[editing]),
  )
  const [text, setText] = useState('')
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
  // RSU boxes for the countries it names, or every country when none.
  const rsuCountries = draft.country_ids.length ? lists.countries.filter((c) => draft.country_ids.includes(c.id)) : lists.countries
  const options = <T extends { id: number }>(list: T[], label: (x: T) => string) =>
    list.map((x) => ({ value: String(x.id), label: label(x) }))

  const save = () => {
    if (!line || !change?.any) return
    onSave(line)
    setDraft(emptyException)
    setText('')
  }

  return (
    <Paper withBorder radius="md" p="lg" bg="gray.0">
      <Stack gap="md">
        <Title order={3} fz={18}>
          {editing === null ? 'Add a rule override' : `Change rule override #${editing + 1}`}
        </Title>

        <TextInput
          label="Type it"
          placeholder="e.g. rating 10 in India gets 18% +5 bonus 15 rsu 1 crore"
          description="Ratings (also “8 to 10”), countries, departments, the raise with %, + what a promotion adds, bonus %, then the RSU amount (60 lakh, 1 crore, 75k) for one country"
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
        <Group gap="sm" align="flex-end" wrap="wrap">
          <Text pb={6}>and an RSU grant of</Text>
          {rsuCountries.map((country) => (
            <Stack key={country.id} gap={2}>
              <Text size="xs" c="dimmed">
                {country.name}
              </Text>
              <RsuInput
                country={country}
                label={`RSU in ${country.name}`}
                w={140}
                value={draft.rsu[country.id] ?? ''}
                onChange={(v) => update({ rsu: { ...draft.rsu, [country.id]: v } })}
              />
            </Stack>
          ))}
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
            {editing === null ? '+ Add rule override' : `Save rule override #${editing + 1}`}
          </Button>
          {(editing !== null || text !== '' || draft !== emptyException) && (
            <Button
              variant="default"
              onClick={() => {
                setDraft(emptyException)
                setText('')
                onCancel()
              }}
            >
              Cancel
            </Button>
          )}
        </Group>
      </Stack>
    </Paper>
  )
}
