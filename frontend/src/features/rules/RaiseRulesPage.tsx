import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  Select,
  Skeleton,
  Stack,
  Tabs,
  Text,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { ExceptionLine, RaiseRulesPage as Page, RuleSet } from '../../api/raiseRules'
import { applyRuleSet, fetchRaiseRules, fetchReviewCycles } from '../../api/raiseRules'
import { currencySymbol } from '../../lib/format'
import { Link } from '../../lib/Link'
import { CountryRules } from './CountryRules'
import { ReviewRules } from './ReviewRules'
import { RuleAudit } from './RuleAudit'
import { CycleNotes } from './CycleNotes'
import { Dot, GivenSentence, PercentInput, RatingWho } from './DefaultRow'
import classes from './DefaultRow.module.css'
import type { CountryDraft, DefaultDraft } from './ruleSet'
import { OpenCloseButton } from './OpenCloseButton'
import {
  andList,
  changesIn,
  countryDraft,
  countryLines,
  defaultCycle,
  defaultDraft,
  defaultLines,
  diff,
  employeesLabel,
  evaluate,
  forCountry,
  inTabOrder,
  oneCountryEach,
  peopleByTile,
  sameRuleSet,
} from './ruleSet'

// The raise for each rating in a review cycle: a default for every country
// and department, then one tab per country for what that country changes
// and its overrides. Applying saves the rule set; no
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

// No rules yet.
const nothing: RuleSet = { default: [], countries: [], exceptions: [] }

function CycleRules({ page }: { page: Page }) {
  const cycle = page.review_cycle
  const draft = cycle.status === 'draft'
  const queryClient = useQueryClient()
  const [defaults, setDefaults] = useState<DefaultDraft>(() => defaultDraft(page.rule_set, page.rating_levels))
  // Every override sits in one country's tab, older ones too.
  const perCountry = <T extends RuleSet>(from: T): T => ({ ...from, exceptions: oneCountryEach(from.exceptions, page.countries) })
  const inForce = page.rule_set && perCountry(page.rule_set)
  const [countries, setCountries] = useState<CountryDraft>(() => countryDraft(page.rule_set?.countries ?? []))
  const [exceptions, setExceptions] = useState<ExceptionLine[]>(() => inForce?.exceptions ?? [])
  // Countries that have their own rules, or were opened with Import. One
  // that ends up changing nothing isn't saved: it still uses the default.
  const withRules = (from: RuleSet) => page.countries.map((c) => c.id).filter((id) => changesIn(from, id) > 0)
  const [imported, setImported] = useState<number[]>(() => (inForce ? withRules(inForce) : []))
  const [tab, setTab] = useState('default')
  // A rule picked in the audit: scrolled to and lit up for a moment.
  const [flash, setFlash] = useState<string | null>(null)
  const pick = (inTab: string, id: string) => {
    setTab(inTab)
    setFlash(id)
    // Once its tab is on the page.
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }))
    window.setTimeout(() => setFlash((current) => (current === id ? null : current)), 1600)
  }
  // The default opens with its + button on a new draft; once rules are
  // applied (or on a published cycle) it is always shown.
  const [defaultOpen, setDefaultOpen] = useState(() => !draft || page.rule_set !== null)
  const [errors, setErrors] = useState<ServerErrors>(noErrors)
  // Apply opens a review of every country's rules first; Save rules saves them.
  const [reviewing, setReviewing] = useState(false)

  const people = peopleByTile(page.rated)
  const { lines, missing } = defaultLines(defaults, page.rating_levels)
  const set: RuleSet = { default: lines, countries: countryLines(countries, defaults, page), exceptions }
  const pending = diff(inForce ? evaluate(inForce, page) : new Map(), evaluate(set, page), people)
  const changed = !sameRuleSet(inForce, set)
  const nothingTyped = lines.length === 0 && set.countries.length === 0 && exceptions.length === 0

  const startFrom = (from: RuleSet) => {
    setDefaultOpen(true)
    setDefaults(defaultDraft(from, page.rating_levels))
    setCountries(countryDraft(from.countries))
    setExceptions(perCountry(from).exceptions)
    setImported(withRules(perCountry(from)))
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
        // Show the tab with the first problem.
        const line = exceptions[Number(Object.keys(fields.exceptions ?? {})[0])]
        if (Object.keys(fields.default ?? {}).length) setTab('default')
        else if (line) setTab(String(line.country_ids[0]))
      } else {
        setErrors({ ...noErrors, base: ["Couldn't apply the rules. Please try again."] })
      }
    },
  })

  return (
    <>
      {!draft && !page.rule_set && (
        <Alert color="gray" variant="light" title={`No rules were applied for ${cycle.name}`} />
      )}

      {draft && !page.rule_set && page.previous && nothingTyped && (
        <Alert color="blue" variant="light" title={`No rules for ${cycle.name} yet`}>
          <Button size="xs" onClick={() => startFrom(page.previous!)}>
            Import from the previous cycle
          </Button>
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

            <Tabs value={tab} onChange={(value) => value && setTab(value)} keepMounted={false}>
              <Tabs.List mb="md" className={classes.tabs} aria-label="Rules for">
                <CountryTab value="default" name="Default" note="every country" />
                {page.countries.map((c) => {
                  const count = changesIn(set, c.id)
                  return (
                    <CountryTab
                      key={c.id}
                      value={String(c.id)}
                      name={`${c.name} ${currencySymbol(c.currency).trim()}`}
                      note={count === 0 ? 'uses the default' : count === 1 ? '1 change' : `${count} changes`}
                      changed={count > 0}
                      // A country starts from the default.
                      disabled={!defaultOpen}
                    />
                  )
                })}
              </Tabs.List>
              <Tabs.Panel value="default">
                <Group
                  id="rule-default"
                  justify="space-between"
                  align="center"
                  mb="xs"
                  wrap="nowrap"
                  bg={flash === 'rule-default' ? 'grape.0' : undefined}
                  style={{ borderRadius: 6, transition: 'background-color 300ms' }}
                >
                  <Text fw={700}>
                    Default · for <b>every country</b> and <b>every department</b>
                  </Text>
                  <Group gap="sm" wrap="nowrap">
                    {draft && !page.rule_set && (
                      <OpenCloseButton
                        open={defaultOpen}
                        label={defaultOpen ? 'Close: Default rule' : 'Open: Add the default rule'}
                        onClick={() => {
                          // × clears what was typed, overrides too; nothing was applied yet.
                          if (defaultOpen) {
                            setDefaults(defaultDraft(null, page.rating_levels))
                            setCountries({})
                            setExceptions([])
                            setImported([])
                          }
                          setDefaultOpen(!defaultOpen)
                        }}
                      />
                    )}
                  </Group>
                </Group>
                {defaultOpen && (
                  <Stack gap={0} aria-label="Default by rating">
                    {page.rating_levels.map((level, index) => {
                      const value = defaults[level.id]
                      const problems = errors.default[String(level.score)]
                      const set = (key: 'raise' | 'promo') => (v: string | number) =>
                        setDefaults({ ...defaults, [level.id]: { ...value, [key]: v === '' ? '' : Number(v) } })
                      return (
                        <div key={level.id} data-testid={`default-${level.score}`} className={classes.row}>
                          <RatingWho level={level} index={index} />
                          {draft ? (
                            <Group gap={10} className={classes.sentence}>
                              <span>gets</span>
                              <PercentInput label={`Rating ${level.score} raise`} value={value.raise} onChange={set('raise')} bold />
                              <span>raise</span>
                              <Dot />
                              <span className={classes.promo}>
                                {level.promotion_allowed ? (
                                  <>
                                    <PercentInput label={`Rating ${level.score} promotion adds`} prefix="+" value={value.promo} onChange={set('promo')} />
                                    <span>more if promoted</span>
                                  </>
                                ) : (
                                  <Text component="span" size="sm" c="dimmed">
                                    no promotion at this rating
                                  </Text>
                                )}
                              </span>
                            </Group>
                          ) : (
                            value.raise !== '' && (
                              <GivenSentence
                                raise={value.raise}
                                promo={value.promo === '' ? null : value.promo}
                              />
                            )
                          )}
                          {problems && (
                            <Text size="xs" c="red" className={classes.problems}>
                              {problems.join(' · ')}
                            </Text>
                          )}
                        </div>
                      )
                    })}
                  </Stack>
                )}
              </Tabs.Panel>
              {page.countries.map((country) => (
                <Tabs.Panel key={country.id} value={String(country.id)}>
                  <CountryRules
                    country={country}
                    page={page}
                    draft={draft}
                    defaults={defaults}
                    set={forCountry(set, country.id)}
                    typed={countries}
                    onType={setCountries}
                    imported={imported.includes(country.id)}
                    onImport={() => setImported([...imported, country.id])}
                    onBackToDefault={() => {
                      setImported(imported.filter((id) => id !== country.id))
                      setCountries(Object.fromEntries(Object.entries(countries).filter(([key]) => !key.startsWith(`${country.id}-`))))
                      setExceptions(exceptions.filter((line) => !line.country_ids.includes(country.id)))
                    }}
                    onOverrides={(lines) =>
                      setExceptions(inTabOrder([...exceptions.filter((line) => !line.country_ids.includes(country.id)), ...lines], page.countries))
                    }
                    problems={exceptions.flatMap((line, i) => (line.country_ids.includes(country.id) ? [errors.exceptions[String(i)]] : []))}
                    people={people}
                    flash={flash}
                  />
                </Tabs.Panel>
              ))}
            </Tabs>
          </Paper>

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
                      Not applied yet{pending.people > 0 && ` · changes the rules for ${employeesLabel(pending.people)}`}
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
                    <Button variant="default" onClick={() => startFrom(inForce ?? nothing)}>
                      Discard changes
                    </Button>
                  )}
                  <Button onClick={() => setReviewing(true)} disabled={missing.length > 0 || !changed} loading={apply.isPending}>
                    Apply rules
                  </Button>
                </Group>
              </Group>
            </Paper>
          )}
        </>
      )}

      <RuleAudit set={inForce} countries={page.countries} onPick={pick} />
      <ReviewRules
        opened={reviewing}
        cycleName={cycle.name}
        set={set}
        lists={page}
        saving={apply.isPending}
        onBack={() => setReviewing(false)}
        onSave={() => apply.mutate(undefined, { onError: () => setReviewing(false) })}
      />
    </>
  )
}

// A tab's name, and under it what that country does with the default.
function CountryTab({ value, name, note, changed, disabled }: { value: string; name: string; note: string; changed?: boolean; disabled?: boolean }) {
  return (
    <Tabs.Tab value={value} disabled={disabled} style={{ flex: 'none' }}>
      <Text fw={600} size="sm" ta="left">
        {name}
      </Text>
      <Text size="xs" ta="left" c={changed ? 'grape.8' : 'gray.7'} fw={changed ? 600 : undefined}>
        {note}
      </Text>
    </Tabs.Tab>
  )
}
