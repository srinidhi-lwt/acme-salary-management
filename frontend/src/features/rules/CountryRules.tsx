import { ActionIcon, Box, Button, Group, Paper, Stack, Text } from '@mantine/core'
import { useState } from 'react'

import type { Country, ExceptionLine, RaiseRulesPage, RuleSet } from '../../api/raiseRules'
import { Dot, GivenSentence, PercentInput, RatingWho } from './DefaultRow'
import classes from './DefaultRow.module.css'
import { ExceptionComposer } from './ExceptionComposer'
import type { CountryDraft, DefaultDraft } from './ruleSet'
import { andList, countryKey, overrideId, percent, replacedBy } from './ruleSet'
import { ExceptionSentence } from './RuleWords'

type Props = {
  country: Country
  page: RaiseRulesPage
  // Only a draft cycle's rules can change.
  draft: boolean
  defaults: DefaultDraft
  // This country's rules as they stand on screen.
  set: RuleSet
  // What every country has typed; an empty box follows the default.
  typed: CountryDraft
  onType: (typed: CountryDraft) => void
  // Its own numbers are open to change. Overrides don't need it.
  imported: boolean
  onImport: () => void
  onBackToDefault: () => void
  onOverrides: (lines: ExceptionLine[]) => void
  // The server's problems with each of its overrides.
  problems: (string[] | undefined)[]
  people: Map<string, number>
  flash: string | null
}

// One country's tab: the default, or what this country changes in it,
// then its rule overrides. The country is the tab, so nothing here asks
// for one.
export function CountryRules(props: Props) {
  return (
    <>
      {props.imported ? <OwnNumbers {...props} /> : <UsesDefault {...props} />}
      <Overrides {...props} />
    </>
  )
}

function UsesDefault({ country, draft, onImport }: Props) {
  return (
    <Paper withBorder radius="md" p="md" style={{ borderStyle: 'dashed' }}>
      <Stack align="flex-start" gap="sm">
        <Text fw={700}>{country.name} uses the default</Text>
        {draft && (
          <>
            <Text c="gray.7">
              To change a raise for the whole country, import it. For some departments only, just add an override below.
            </Text>
            <Button variant="default" onClick={onImport}>
              Import from the default
            </Button>
          </>
        )}
      </Stack>
    </Paper>
  )
}

function OwnNumbers({ country, page, draft, defaults, typed, onType, onBackToDefault, flash }: Props) {
  return (
    <>
      <Group
        id={`rule-country-${country.id}`}
        justify="space-between"
        mb="xs"
        bg={flash === `rule-country-${country.id}` ? 'grape.0' : undefined}
        style={{ borderRadius: 6, transition: 'background-color 300ms' }}
      >
        <div>
          <Text fw={700}>{country.name} · for every department</Text>
          {draft && (
            <Text size="sm" c="gray.7">
              Imported from the default. Type to change a number; clear it to go back.
            </Text>
          )}
        </div>
        {draft && (
          <Button variant="default" onClick={onBackToDefault}>
            Go back to the default
          </Button>
        )}
      </Group>
      <Stack gap={0} aria-label={`${country.name} by rating`}>
        {page.rating_levels.map((level, index) => {
          const key = countryKey(country.id, level.id)
          const own = typed[key] ?? { raise: '', promo: '' }
          const base = defaults[level.id]
          const change = (part: 'raise' | 'promo') => (v: string | number) =>
            onType({ ...typed, [key]: { ...own, [part]: v === '' ? '' : Number(v) } })
          const differs = (part: 'raise' | 'promo') => own[part] !== '' && own[part] !== base[part]
          // The default this country replaces, crossed out.
          const was = (part: 'raise' | 'promo') =>
            differs(part) &&
            base[part] !== '' && (
              <Text component="s" size="sm" c="gray.7" td="line-through 2px var(--mantine-color-red-7)" data-testid={`was-${part}-${level.score}`}>
                {percent(base[part])}
              </Text>
            )
          const box = (part: 'raise' | 'promo', name: string, prefix?: string) => (
            <PercentInput
              label={`${country.name} rating ${level.score} ${name}`}
              prefix={prefix}
              placeholder={base[part] === '' ? undefined : `${prefix ?? ''}${base[part]}`}
              value={own[part]}
              onChange={change(part)}
              bold={differs(part)}
              changed={differs(part)}
            />
          )
          const raise = own.raise === '' ? base.raise : own.raise
          const promo = own.promo === '' ? base.promo : own.promo
          return (
            <div key={level.id} data-testid={`country-${level.score}`} className={classes.row}>
              <RatingWho level={level} index={index} />
              {draft ? (
                <Group gap={10} className={`${classes.sentence} ${classes.follows}`}>
                  <span>gets</span>
                  {box('raise', 'raise')}
                  {was('raise')}
                  <span>raise</span>
                  <Dot />
                  {level.promotion_allowed ? (
                    <>
                      {box('promo', 'promotion adds', '+')}
                      {was('promo')}
                      <span>more if promoted</span>
                    </>
                  ) : (
                    <Text component="span" size="sm" c="dimmed">
                      no promotion at this rating
                    </Text>
                  )}
                </Group>
              ) : (
                raise !== '' && (
                  <Group gap="sm">
                    <GivenSentence raise={raise} promo={promo === '' ? null : promo} />
                    {(differs('raise') || differs('promo')) && base.raise !== '' && (
                      <Text size="sm" c="gray.7">
                        default: {percent(base.raise)}
                        {base.promo !== '' && `, +${percent(base.promo)} if promoted`}
                      </Text>
                    )}
                  </Group>
                )
              )}
            </div>
          )
        })}
      </Stack>
    </>
  )
}

function Overrides({ country, page, draft, set, imported, onOverrides, problems, people, flash }: Props) {
  const lines = set.exceptions
  const [editing, setEditing] = useState<number | null>(null)
  // Only this country, so everything below counts within its tab.
  const lists = { ...page, countries: [country] }
  const overlaps = replacedBy(lines, lists)

  return (
    <>
      <Text fw={700} mt="xl" mb="xs">
        Rule overrides
      </Text>
      {lines.length === 0 ? (
        <Text c="gray.7">None: every department in {country.name} gets {imported ? 'the numbers above' : 'the default'}.</Text>
      ) : (
        <Stack gap={0} aria-label="Rule overrides">
          {lines.map((line, index) => {
            const overlap = overlaps[index]
            const by = andList(overlap.by.map((j) => `Override ${j + 1}`))
            const id = overrideId(country.id, index)
            return (
              <Group
                key={index}
                id={id}
                justify="space-between"
                wrap="nowrap"
                py="sm"
                px="sm"
                bg={editing === index ? 'yellow.0' : flash === id ? 'grape.0' : undefined}
                style={{ borderTop: '1px solid var(--mantine-color-gray-2)', transition: 'background-color 300ms' }}
                data-testid="exception"
              >
                <div>
                  <Text fw={700}>Override {index + 1}</Text>
                  <Text>
                    <ExceptionSentence line={line} lists={lists} />
                  </Text>
                  {overlap.replaced > 0 && (
                    <Text size="xs" c="orange.8" fw={600}>
                      {overlap.replaced === overlap.total
                        ? `Fully replaced by ${by}${draft ? ': remove it?' : ''}`
                        : `Partly replaced by ${by}`}
                    </Text>
                  )}
                  {problems[index] && (
                    <Text size="xs" c="red">
                      {problems[index].join(' · ')}
                    </Text>
                  )}
                </div>
                {draft && (
                  <Group gap={4} wrap="nowrap">
                    <Button size="compact-sm" variant="subtle" onClick={() => setEditing(index)}>
                      Edit
                    </Button>
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      onClick={() => {
                        onOverrides(lines.filter((_, i) => i !== index))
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
      {draft && (
        <Box mt="md">
          <ExceptionComposer
            key={editing ?? 'new'}
            country={country}
            lists={lists}
            people={people}
            set={set}
            editing={editing}
            onSave={(line) => {
              onOverrides(editing === null ? [...lines, line] : lines.map((l, i) => (i === editing ? line : l)))
              setEditing(null)
            }}
            onCancel={() => setEditing(null)}
          />
        </Box>
      )}
    </>
  )
}
