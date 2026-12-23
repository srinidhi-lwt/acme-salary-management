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
import type { Added, ExceptionLine, RaiseRulesPage as Page, RuleSet } from '../../api/raiseRules'
import { applyRuleSet, fetchRaiseRules, fetchReviewCycles } from '../../api/raiseRules'
import { formatDate } from '../../lib/format'
import { Link } from '../../lib/Link'
import { ExceptionComposer } from './ExceptionComposer'
import { RuleHistory } from './RuleHistory'
import { CycleNotes } from './CycleNotes'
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
  const cycle = cycles.data?.review_cycles.find((c) => c.id === cycleId)
  const page = useQuery({
    queryKey: ['raise-rules', cycleId],
    queryFn: () => fetchRaiseRules(cycleId!),
    enabled: cycleId !== undefined,
  })

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end">
        <div>
          <Group gap="sm">
            <Title order={2}>Appraisal rules</Title>
            {cycle && cycle.status !== 'draft' && (
              <Badge variant="light" color="green" tt="none">
                Published
              </Badge>
            )}
          </Group>
        </div>
        {cycles.data && (
          <Select
            label="Appraisal cycle"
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

      {cycle && <CycleNotes cycle={cycle} />}

      {cycles.isError || page.isError ? (
        <Alert color="red" title="Couldn't load the appraisal rules">
          Please try again in a moment.
        </Alert>
      ) : cycles.data?.review_cycles.length === 0 ? (
        <Alert color="gray" title="No appraisal cycles yet">
          Create one on <Link to="/cycles">Appraisal cycles</Link> first.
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
  // The default opens with its + button on a new draft; once rules are
  // applied (or on a published cycle) it is always shown.
  const [defaultOpen, setDefaultOpen] = useState(() => !draft || page.rule_set !== null)
  const [errors, setErrors] = useState<ServerErrors>(noErrors)

  const people = peopleByTile(page.rated)
  const { lines, missing } = defaultLines(defaults, page.rating_levels)
  const set: RuleSet = { default: lines, exceptions }
  const pending = diff(page.rule_set ? evaluate(page.rule_set, page) : new Map(), evaluate(set, page), people)
  const changed = !sameRuleSet(page.rule_set, set)
  const overlaps = replacedBy(exceptions, page)
  const nothingTyped = lines.length === 0 && exceptions.length === 0

  const startFrom = (from: RuleSet) => {
    setDefaultOpen(true)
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
      {!draft && !page.rule_set && (
        <Alert color="gray" variant="light" title={`No rules were applied for ${cycle.name}`} />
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
                Rules
              </Title>
            </Group>

            <Group justify="space-between" align="center" mb="xs" wrap="nowrap">
              <Text fw={700}>
                Default · for <b>every country</b> and <b>every department</b>
              </Text>
              <Group gap="sm" wrap="nowrap">
                {defaultOpen && (
                  <AddedBy added={sameDefault(page.rule_set?.default, lines) ? page.rule_set?.default_added : undefined} draft={draft} />
                )}
                {draft && !page.rule_set && (
                  <ActionIcon
                    variant={defaultOpen ? 'subtle' : 'filled'}
                    color={defaultOpen ? 'gray' : 'grape'}
                    size="lg"
                    radius="xl"
                    aria-label={defaultOpen ? 'Close: Default rule' : 'Open: Add the default rule'}
                    aria-expanded={defaultOpen}
                    onClick={() => {
                      // × clears what was typed, overrides too; nothing was applied yet.
                      if (defaultOpen) {
                        setDefaults(defaultDraft(null, page.rating_levels))
                        setExceptions([])
                        setEditing(null)
                      }
                      setDefaultOpen(!defaultOpen)
                    }}
                  >
                    <Text fz={22} lh={1} c="inherit">
                      {defaultOpen ? '×' : '+'}
                    </Text>
                  </ActionIcon>
                )}
              </Group>
            </Group>
            {defaultOpen && (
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
            )}


            {/* Overrides come after the default: they change it for some. */}
            {defaultOpen && (
              <>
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
                  const by = andList(overlap.by.map((j) => `Override ${j + 1}`))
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
                            Override {index + 1}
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
                          <ActionIcon variant="subtle" color="gray" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Move override ${index + 1} up`}>
                            ↑
                          </ActionIcon>
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            disabled={index === exceptions.length - 1}
                            onClick={() => move(index, index + 1)}
                            aria-label={`Move override ${index + 1} down`}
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
                            aria-label={`Remove override ${index + 1}`}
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
              </>
            )}
          </Paper>

          {draft && defaultOpen && (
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
                      <Link to={`/cycles/${cycle.id}`} size="sm" fw={600}>
                        Next: publish the cycle →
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



