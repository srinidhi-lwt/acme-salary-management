import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { Added, ExceptionLine, RaiseRulesPage as Page, RuleSet } from '../../api/raiseRules'
import { applyRuleSet, fetchRaiseRules, fetchReviewCycles } from '../../api/raiseRules'
import { formatDate, formatMoney } from '../../lib/format'
import { Link } from '../../lib/Link'
import { ExceptionComposer } from './ExceptionComposer'
import { RuleHistory } from './RuleHistory'
import { RsuInput } from './RsuInput'
import { BonusWord, ExceptionSentence, PercentWord } from './RuleWords'
import type { DefaultDraft } from './ruleSet'
import {
  andList,
  defaultCycle,
  defaultDraft,
  defaultLines,
  diff,
  evaluate,
  peopleByTile,
  peopleLabel,
  percent,
  peopleCovered,
  replacedBy,
  sameDefault,
  sameRuleSet,
} from './ruleSet'

// The raise for each rating in a review cycle: a default for every country
// and department, and exceptions to it. Applying saves the rule set; no
// pay changes. Earlier cycles show how their rounds were set.
export function RaiseRulesPage() {
  const cycles = useQuery({ queryKey: ['review-cycles'], queryFn: fetchReviewCycles })
  // ?cycle=15 opens that cycle (from a round's page).
  const [pickedCycle, setPickedCycle] = useState<number | null>(() => Number(new URLSearchParams(window.location.search).get('cycle')) || null)
  const cycleId = pickedCycle ?? defaultCycle(cycles.data?.review_cycles)?.id
  const page = useQuery({
    queryKey: ['raise-rules', cycleId],
    queryFn: () => fetchRaiseRules(cycleId!),
    enabled: cycleId !== undefined,
  })

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Raise rules</Title>
          <Text c="dimmed" size="sm">
            A default for everyone, then rule overrides · applying saves the rules, no pay changes
          </Text>
        </div>
        {cycles.data && (
          <Select
            label="Review cycle"
            w={260}
            data={cycles.data.review_cycles.map((c) => ({
              value: String(c.id),
              label: `${c.name} · ${c.status === 'draft' ? 'Draft' : 'Published'}`,
            }))}
            value={cycleId === undefined ? null : String(cycleId)}
            onChange={(value) => value && setPickedCycle(Number(value))}
            allowDeselect={false}
          />
        )}
      </Group>

      {cycles.isError || page.isError ? (
        <Alert color="red" title="Couldn't load the raise rules">
          Please try again in a moment.
        </Alert>
      ) : cycles.data?.review_cycles.length === 0 ? (
        <Alert color="gray" title="No review cycles yet">
          Review cycles and ratings come from Performance management. None are loaded here yet: run the seed to load
          them.
        </Alert>
      ) : !page.data ? (
        <Skeleton height={420} radius="md" />
      ) : (
        <CycleRules key={`${page.data.review_cycle.id}-${page.data.rule_set?.batch_id ?? 0}`} page={page.data} />
      )}
    </Stack>
  )
}

type ServerErrors = { base: string[]; default: Record<string, string[]>; exceptions: Record<string, string[]> }
const noErrors: ServerErrors = { base: [], default: {}, exceptions: {} }

function CycleRules({ page }: { page: Page }) {
  const cycle = page.review_cycle
  const draft = cycle.status === 'draft'
  const queryClient = useQueryClient()
  const [defaults, setDefaults] = useState<DefaultDraft>(() => defaultDraft(page.rule_set, page.rating_levels))
  const [exceptions, setExceptions] = useState<ExceptionLine[]>(() => page.rule_set?.exceptions ?? [])
  const [editing, setEditing] = useState<number | null>(null)
  const [errors, setErrors] = useState<ServerErrors>(noErrors)

  const people = peopleByTile(page.rated)
  const { lines, missing } = defaultLines(defaults, page.rating_levels)
  const set: RuleSet = { default: lines, exceptions }
  const pending = diff(page.rule_set ? evaluate(page.rule_set, page) : new Map(), evaluate(set, page), people)
  const changed = !sameRuleSet(page.rule_set, set)
  const overlaps = replacedBy(exceptions, page)
  const nothingTyped = lines.length === 0 && exceptions.length === 0

  const startFrom = (from: RuleSet) => {
    setDefaults(defaultDraft(from, page.rating_levels))
    setExceptions(from.exceptions)
    setEditing(null)
  }

  const apply = useMutation({
    mutationFn: () => applyRuleSet(cycle.id, set),
    onSuccess: () => {
      notifications.show({ color: 'green', title: 'Rules applied', message: `Saved for ${cycle.name} · no pay changes` })
      void queryClient.invalidateQueries({ queryKey: ['raise-rules', cycle.id] })
      void queryClient.invalidateQueries({ queryKey: ['review-cycles'] })
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        const fields = error.fieldErrors as unknown as Partial<ServerErrors>
        setErrors({
          base: fields.base?.length ? fields.base : Object.keys(fields).length === 0 ? error.messages : [],
          default: fields.default ?? {},
          exceptions: fields.exceptions ?? {},
        })
      } else {
        setErrors({ ...noErrors, base: ["Couldn't apply the rules. Please try again."] })
      }
    },
  })

  const move = (from: number, to: number) => {
    const next = [...exceptions]
    const [line] = next.splice(from, 1)
    next.splice(to, 0, line)
    setExceptions(next)
    setEditing(null)
  }

  return (
    <>
      <Paper withBorder radius="md" p="md">
        <Group gap="lg">
          <Fact label="Review cycle" value={cycle.name} />
          <Fact label="Ratings for" value={`${formatDate(cycle.starts_on)} – ${formatDate(cycle.ends_on)}`} />
          <Fact label="Raise from" value={formatDate(cycle.raise_effective_on)} />
          <div>
            <Text size="xs" c="dimmed">
              Status
            </Text>
            <Badge mt={4} variant={draft ? 'outline' : 'light'} color={draft ? 'orange' : 'gray'} tt="none">
              {draft ? 'Draft: rules can change' : 'Published: rules are final'}
            </Badge>
          </div>
        </Group>
      </Paper>

      {!draft && (
        <Alert color="gray" variant="light" title={`${cycle.name} is published`}>
          {page.rule_set ? 'These are the rules its raises came from. They can’t change.' : 'No rules were applied for it.'}
        </Alert>
      )}

      {draft && !page.rule_set && page.previous && nothingTyped && (
        <Alert color="blue" variant="light" title={`No rules for ${cycle.name} yet`}>
          <Group justify="space-between">
            <Text size="sm">Start from last year’s, then change what’s different.</Text>
            <Button size="xs" onClick={() => startFrom(page.previous!)}>
              Start from {page.previous.review_cycle}’s rules
            </Button>
          </Group>
        </Alert>
      )}

      {(draft || page.rule_set) && (
        <>
          <Alert color="yellow" variant="light" title="Left out of this round" data-testid="left-out">
            <Text size="sm">
              People <b>on notice</b>, and people who joined <b>less than 6 months</b> before the raise on{' '}
              {formatDate(cycle.raise_effective_on)} (joined after {formatDate(sixMonthsBefore(cycle.raise_effective_on))}),
              get no raise in {cycle.name}, whatever the rules say.
            </Text>
          </Alert>

          <Paper withBorder radius="md" p="lg">
            <Group justify="space-between" align="baseline" mb="md">
              <Title order={3} fz={18}>
                Rules
              </Title>
              <Text size="sm" c="dimmed">
                The default first · then rule overrides, in order · a later one wins where they overlap
              </Text>
            </Group>

            <Group justify="space-between" align="baseline" mb="xs">
              <Text fw={700}>
                Default · for <b>every country</b> and <b>every department</b>
              </Text>
              <AddedBy added={sameDefault(page.rule_set?.default, lines) ? page.rule_set?.default_added : undefined} draft={draft} />
            </Group>
            <Text size="sm" c="dimmed" mb="sm">
              Bonus: % of the yearly salary before the raise, paid once · RSU: a fixed grant per country, below · empty =
              none · neither is added to the salary
            </Text>
            <SimpleGrid cols={{ base: 2, sm: 3, lg: 6 }} spacing="sm">
              {page.rating_levels.map((level) => {
                const value = defaults[level.id]
                const problems = errors.default[String(level.score)]
                return (
                  <Paper key={level.id} withBorder radius="md" p="sm" data-testid={`default-${level.score}`}>
                    <Text fw={800} fz={22} lh={1}>
                      {level.score}
                    </Text>
                    <Text size="xs" c="dimmed" mb="xs" h={32}>
                      {level.label}
                    </Text>
                    {draft ? (
                      <Stack gap={6}>
                        <NumberInput
                          aria-label={`Rating ${level.score} raise`}
                          suffix="%"
                          min={0}
                          max={100}
                          decimalScale={2}
                          value={value.raise}
                          onChange={(v) => setDefaults({ ...defaults, [level.id]: { ...value, raise: v === '' ? '' : Number(v) } })}
                        />
                        {level.promotion_allowed && (
                          <NumberInput
                            aria-label={`Rating ${level.score} promotion adds`}
                            prefix="+"
                            suffix="% if promoted"
                            min={0}
                            max={100}
                            decimalScale={2}
                            size="xs"
                            value={value.promo}
                            onChange={(v) => setDefaults({ ...defaults, [level.id]: { ...value, promo: v === '' ? '' : Number(v) } })}
                          />
                        )}
                        <NumberInput
                          aria-label={`Rating ${level.score} bonus`}
                          prefix="Bonus "
                          suffix="%"
                          placeholder="Bonus: none"
                          min={0}
                          max={100}
                          decimalScale={2}
                          size="xs"
                          value={value.bonus}
                          onChange={(v) => setDefaults({ ...defaults, [level.id]: { ...value, bonus: v === '' ? '' : Number(v) } })}
                        />
                      </Stack>
                    ) : (
                      value.raise !== '' && (
                        <Text>
                          <PercentWord>{percent(value.raise)}</PercentWord>
                          {value.promo !== '' && (
                            <Text component="span" size="sm" c="grape.8">
                              {' '}
                              +{percent(value.promo)} if promoted
                            </Text>
                          )}
                          <BonusWord bonus={value.bonus} />
                        </Text>
                      )
                    )}
                    {problems && (
                      <Text size="xs" c="red" mt={4}>
                        {problems.join(' · ')}
                      </Text>
                    )}
                  </Paper>
                )
              })}
            </SimpleGrid>

            <Text fw={700} mt="lg" mb={4}>
              RSU grant · per rating and country
            </Text>
            <Text size="sm" c="dimmed" mb="xs">
              A fixed amount in each country's currency · half for someone who joined 6–12 months before the raise
            </Text>
            <Table.ScrollContainer minWidth={760}>
              <Table withTableBorder withColumnBorders verticalSpacing={6} aria-label="RSU grant per rating and country">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Rating</Table.Th>
                    {page.countries.map((country) => (
                      <Table.Th key={country.id} ta="right">
                        {country.name}{' '}
                        <Text component="span" size="xs" c="dimmed">
                          {country.currency}
                        </Text>
                      </Table.Th>
                    ))}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {page.rating_levels.map((level) => {
                    const value = defaults[level.id]
                    return (
                      <Table.Tr key={level.id}>
                        <Table.Td fw={700}>{level.score}</Table.Td>
                        {page.countries.map((country) => {
                          const amount = value.rsu[country.id] ?? ''
                          return (
                            <Table.Td key={country.id} ta="right" style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                              {draft ? (
                                <RsuInput
                                  country={country}
                                  label={`Rating ${level.score} RSU in ${country.name}`}
                                  value={amount}
                                  onChange={(v) =>
                                    setDefaults({ ...defaults, [level.id]: { ...value, rsu: { ...value.rsu, [country.id]: v } } })
                                  }
                                />
                              ) : amount ? (
                                formatMoney(amount, country.currency)
                              ) : (
                                <Text component="span" c="dimmed">
                                  —
                                </Text>
                              )}
                            </Table.Td>
                          )
                        })}
                      </Table.Tr>
                    )
                  })}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>

            <Text fw={700} mt="xl" mb="xs">
              Rule overrides
            </Text>
            {exceptions.length === 0 ? (
              <Text c="dimmed">None: the default applies everywhere.</Text>
            ) : (
              <Stack gap={0} aria-label="Rule overrides">
                {exceptions.map((line, index) => {
                  const overlap = overlaps[index]
                  const problems = errors.exceptions[String(index)]
                  const by = andList(overlap.by.map((j) => `#${j + 1}`))
                  return (
                    <Group
                      key={index}
                      justify="space-between"
                      wrap="nowrap"
                      py="sm"
                      px="sm"
                      bg={editing === index ? 'yellow.0' : undefined}
                      style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}
                      data-testid="exception"
                    >
                      <div>
                        <Text>
                          <Text component="span" fw={700} c="dimmed" mr={6}>
                            #{index + 1}
                          </Text>
                          <ExceptionSentence line={line} lists={page} />
                        </Text>
                        <Group gap="xs">
                          <AddedBy added={line.added} draft={draft} />
                          <Text size="xs" c="dimmed">
                            · {peopleLabel(peopleCovered(line, page, people))} rated
                          </Text>
                        </Group>
                        {overlap.replaced > 0 && (
                          <Text size="xs" c="orange.8" fw={600}>
                            {overlap.replaced === overlap.total
                              ? `Fully replaced by ${by}${draft ? ': remove it?' : ''}`
                              : `Partly replaced by ${by}`}
                          </Text>
                        )}
                        {problems && (
                          <Text size="xs" c="red">
                            {problems.join(' · ')}
                          </Text>
                        )}
                      </div>
                      {draft && (
                        <Group gap={4} wrap="nowrap">
                          <Button size="compact-sm" variant="subtle" onClick={() => setEditing(index)}>
                            Edit
                          </Button>
                          <ActionIcon variant="subtle" color="gray" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Move #${index + 1} up`}>
                            ↑
                          </ActionIcon>
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            disabled={index === exceptions.length - 1}
                            onClick={() => move(index, index + 1)}
                            aria-label={`Move #${index + 1} down`}
                          >
                            ↓
                          </ActionIcon>
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            onClick={() => {
                              setExceptions(exceptions.filter((_, i) => i !== index))
                              setEditing(null)
                            }}
                            aria-label={`Remove #${index + 1}`}
                          >
                            ✕
                          </ActionIcon>
                        </Group>
                      )}
                    </Group>
                  )
                })}
              </Stack>
            )}
          </Paper>

          {draft && (
            <ExceptionComposer
              key={editing ?? 'new'}
              lists={page}
              people={people}
              set={set}
              editing={editing}
              onSave={(line) => {
                setExceptions(
                  editing === null ? [...exceptions, line] : exceptions.map((l, i) => (i === editing ? line : l)),
                )
                setEditing(null)
              }}
              onCancel={() => setEditing(null)}
            />
          )}

          {draft && (
            <Paper
              withBorder
              radius="md"
              p="md"
              shadow="sm"
              bg={changed ? 'grape.0' : undefined}
              style={{ position: 'sticky', bottom: 12, zIndex: 2 }}
            >
              <Group justify="space-between">
                <div>
                  {missing.length > 0 ? (
                    <Text fw={600}>
                      Fill in the default for rating{missing.length === 1 ? '' : 's'} {andList(missing.map(String))}
                    </Text>
                  ) : changed ? (
                    <Text fw={600} data-testid="pending">
                      Not applied yet{pending.people > 0 && ` · changes the rules for ${peopleLabel(pending.people)}`}
                    </Text>
                  ) : (
                    <Group gap="md">
                      <Text fw={600} c="green.8" data-testid="pending">
                        ✓ All applied
                      </Text>
                      <Link to={`/rounds/${cycle.id}`} size="sm" fw={600}>
                        Next: publish the round →
                      </Link>
                    </Group>
                  )}
                  {errors.base.map((message) => (
                    <Text key={message} size="sm" c="red">
                      {message}
                    </Text>
                  ))}
                </div>
                <Group gap="sm">
                  {changed && !nothingTyped && (
                    <Button variant="default" onClick={() => startFrom(page.rule_set ?? { default: [], exceptions: [] })}>
                      Discard changes
                    </Button>
                  )}
                  <Button onClick={() => apply.mutate()} disabled={missing.length > 0 || !changed} loading={apply.isPending}>
                    Apply rules
                  </Button>
                </Group>
              </Group>
            </Paper>
          )}
        </>
      )}

      <RuleHistory page={page} />
    </>
  )
}

// "Added by Meera Iyer · 23 Dec 2026", or "Not applied yet" while it's new.
function AddedBy({ added, draft }: { added?: Added; draft: boolean }) {
  if (!added) return draft ? <Text size="xs" c="grape.7" fw={600}>Not applied yet</Text> : null
  return (
    <Text size="xs" c="dimmed">
      Added by <b>{added.by}</b> · {formatDate(added.at.slice(0, 10))}
    </Text>
  )
}

// A date six months before an ISO date: joined after it, too new for the round.
function sixMonthsBefore(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 - 6, d))
  return date.toISOString().slice(0, 10)
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text fw={600}>{value}</Text>
    </div>
  )
}
