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
  Text,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { ExceptionLine, RaiseRulesPage as Page, RuleSet } from '../../api/raiseRules'
import { applyRuleSet, fetchRaiseRules, fetchReviewCycles } from '../../api/raiseRules'
import { formatDate } from '../../lib/format'
import { ExceptionComposer } from './ExceptionComposer'
import { RuleHistory } from './RuleHistory'
import { CountryWord, ExceptionSentence, PercentWord } from './RuleWords'
import type { DefaultDraft } from './ruleSet'
import {
  andList,
  defaultCycle,
  defaultDraft,
  defaultLines,
  diff,
  evaluate,
  exceptionTilesByCountry,
  peopleByTile,
  peopleLabel,
  percent,
  reach,
  replacedBy,
  sameRuleSet,
  tileLabel,
} from './ruleSet'

// The raise for each rating in a review cycle: a default for every country
// and department, and exceptions to it. Applying saves the rule set; no
// pay changes. Earlier cycles show how their rounds were set.
export function RaiseRulesPage() {
  const cycles = useQuery({ queryKey: ['review-cycles'], queryFn: fetchReviewCycles })
  const [pickedCycle, setPickedCycle] = useState<number | null>(null)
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
              label: `${c.name} · ${c.status === 'draft' ? 'Draft' : 'Raised'}`,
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
  const tiles = evaluate(set, page)
  const pending = diff(page.rule_set ? evaluate(page.rule_set, page) : new Map(), tiles, people)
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
    onSuccess: ({ rules_changed }) => {
      notifications.show({
        color: 'green',
        title: 'Rules applied',
        message: `${rules_changed} rule${rules_changed === 1 ? '' : 's'} changed in ${cycle.name} · no pay changes`,
      })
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
              {draft ? 'Draft: rules can change' : 'Raised: rules are final'}
            </Badge>
          </div>
        </Group>
      </Paper>

      {!draft && (
        <Alert color="gray" variant="light" title={`${cycle.name} is raised`}>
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
          <Paper withBorder radius="md" p="lg">
            <Group justify="space-between" align="baseline" mb="md">
              <Title order={3} fz={18}>
                1 · Default
              </Title>
              <Text size="sm" c="dimmed">
                For <b>every country</b> and <b>every department</b>
              </Text>
            </Group>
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
          </Paper>

          <Paper withBorder radius="md" p="lg">
            <Group justify="space-between" align="baseline" mb="sm">
              <Title order={3} fz={18}>
                2 · Rule overrides
              </Title>
              <Text size="sm" c="dimmed">
                In order · a later one wins where they overlap
              </Text>
            </Group>
            {exceptions.length === 0 ? (
              <Text c="dimmed">None: the default applies everywhere.</Text>
            ) : (
              <Stack gap={0} aria-label="Rule overrides">
                {exceptions.map((line, index) => {
                  const covered = reach(line, page, people)
                  const overlap = overlaps[index]
                  const problems = errors.exceptions[String(index)]
                  return (
                    <Group
                      key={index}
                      justify="space-between"
                      wrap="nowrap"
                      py="sm"
                      px="sm"
                      bg={editing === index ? 'yellow.0' : undefined}
                      style={{ borderTop: index === 0 ? undefined : '1px solid var(--mantine-color-gray-2)' }}
                      data-testid="exception"
                    >
                      <div>
                        <Text>
                          <Text component="span" fw={700} c="dimmed" mr={6}>
                            #{index + 1}
                          </Text>
                          <ExceptionSentence line={line} lists={page} />
                        </Text>
                        <Text size="xs" c="dimmed">
                          {tileLabel(covered.tiles)} · {peopleLabel(covered.people)}
                        </Text>
                        {overlap.replaced > 0 && (
                          <Text size="xs" c="orange.8" fw={600}>
                            {overlap.replaced === overlap.total
                              ? `Fully replaced by ${andList(overlap.by.map((j) => `#${j + 1}`))}${draft ? ': remove it?' : ''}`
                              : `${overlap.replaced} of its ${overlap.total} tiles replaced by ${andList(overlap.by.map((j) => `#${j + 1}`))}`}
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

          {lines.length > 0 && (
            <Paper withBorder radius="md" p="lg">
              <Title order={3} fz={18} mb="sm">
                3 · Result
              </Title>
              <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="xs" aria-label="Result by country">
                {exceptionTilesByCountry(tiles, page).map(({ country, tiles: count }) => (
                  <Text key={country.id} size="sm">
                    <CountryWord>{country.name}</CountryWord>{' '}
                    {count === 0 ? 'default' : `default except ${tileLabel(count)}`}
                  </Text>
                ))}
              </SimpleGrid>
            </Paper>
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
                      Not applied yet · {tileLabel(pending.tiles)} change · {peopleLabel(pending.people)}
                    </Text>
                  ) : (
                    <Text fw={600} c="green.8" data-testid="pending">
                      ✓ All applied
                    </Text>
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
