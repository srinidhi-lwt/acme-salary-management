import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  SegmentedControl,
  Select,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
  UnstyledButton,
} from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import type { RaiseRulesPage as Page } from '../../api/raiseRules'
import { fetchRaiseRules, fetchReviewCycles } from '../../api/raiseRules'
import { formatDate } from '../../lib/format'
import { AddRuleModal } from './AddRuleModal'
import type { Cell } from './ruleGrid'
import { cellKey, defaultCountry, defaultCycle, percent, ratedByCell, rulesByCell } from './ruleGrid'

// The raise for each rating, by country and department, in one review
// cycle. HR adds rules here; applying a rule only saves it.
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
            The raise for each rating, by country and department · applying a rule only saves it, no pay changes
          </Text>
        </div>
        {cycles.data && (
          <Select
            label="Review cycle"
            w={240}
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
        <CycleRules key={page.data.review_cycle.id} page={page.data} />
      )}
    </Stack>
  )
}

function CycleRules({ page }: { page: Page }) {
  const cycle = page.review_cycle
  const draft = cycle.status === 'draft'
  const [countryId, setCountryId] = useState<number | undefined>(() => defaultCountry(page))
  const [form, setForm] = useState<Partial<Cell> | null>(null)

  const rules = rulesByCell(page.rules)
  const rated = ratedByCell(page.rated)
  const country = page.countries.find((c) => c.id === countryId)
  const inCountry = page.rules.filter((rule) => rule.country_id === countryId).length
  const total = page.departments.length * page.rating_levels.length

  return (
    <>
      <Paper withBorder radius="md" p="md">
        <Group justify="space-between" gap="md">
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
          <Button onClick={() => setForm({ country_id: countryId })} disabled={!draft} title={draft ? undefined : `${cycle.name} is raised`}>
            Add rule
          </Button>
        </Group>
      </Paper>

      {!draft && (
        <Alert color="gray" variant="light" title={`${cycle.name} is raised`}>
          Its rules can&apos;t change.{page.changes.length === 0 && ' No rules were applied in this app for it.'}
        </Alert>
      )}

      <Group justify="space-between" align="center">
        <SegmentedControl
          value={countryId === undefined ? '' : String(countryId)}
          onChange={(value) => setCountryId(Number(value))}
          data={page.countries.map((c) => ({ value: String(c.id), label: c.name }))}
          aria-label="Country"
        />
        <Text size="sm" c="dimmed" data-testid="coverage">
          {inCountry} of {total} rules set for {country?.name ?? 'this country'}
        </Text>
      </Group>

      <Paper withBorder radius="md">
        <Table.ScrollContainer minWidth={900}>
          <Table verticalSpacing="xs" horizontalSpacing="sm" withColumnBorders aria-label="Raise rules by department and rating">
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={150}>Department</Table.Th>
                {page.rating_levels.map((level) => (
                  <Table.Th key={level.id} ta="center">
                    <Text fw={700} size="sm">
                      {level.score}
                    </Text>
                    <Text size="xs" c="dimmed" fw={400}>
                      {level.label}
                    </Text>
                  </Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {page.departments.map((department) => (
                <Table.Tr key={department.id}>
                  <Table.Td fw={600}>{department.name}</Table.Td>
                  {page.rating_levels.map((level) => {
                    const cell = { country_id: countryId ?? 0, department_id: department.id, rating_level_id: level.id }
                    const rule = rules.get(cellKey(cell))
                    const people = rated.get(cellKey(cell)) ?? 0
                    const label = `${department.name}, rating ${level.score}: ${rule ? percent(rule.raise_percent) : 'no rule'}`
                    const content = (
                      <Stack gap={0} align="center" py={4}>
                        {rule ? (
                          <>
                            <Text fw={700}>{percent(rule.raise_percent)}</Text>
                            {rule.promotion_extra_percent !== null && (
                              <Text size="xs" c="grape.7">
                                +{percent(rule.promotion_extra_percent)} if promoted
                              </Text>
                            )}
                          </>
                        ) : (
                          <Text c="dimmed">{draft ? '+ Add' : '—'}</Text>
                        )}
                        <Text size="xs" c="dimmed">
                          {people.toLocaleString()} rated
                        </Text>
                      </Stack>
                    )
                    return (
                      <Table.Td key={level.id} p={0} bg={rule ? 'grape.0' : undefined}>
                        {draft ? (
                          <UnstyledButton w="100%" onClick={() => setForm(cell)} aria-label={label}>
                            {content}
                          </UnstyledButton>
                        ) : (
                          <div aria-label={label}>{content}</div>
                        )}
                      </Table.Td>
                    )
                  })}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Paper>

      <RulesApplied page={page} />

      <AddRuleModal page={page} start={form ?? {}} opened={form !== null} onClose={() => setForm(null)} />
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

// Every rule applied in this cycle, newest first. A later rule for the same
// group replaces an earlier one; nothing is ever edited or deleted.
function RulesApplied({ page }: { page: Page }) {
  const name = <T extends { id: number; name: string }>(list: T[], id: number) => list.find((x) => x.id === id)?.name ?? '?'
  const level = (id: number) => page.rating_levels.find((l) => l.id === id)

  return (
    <Paper withBorder radius="md">
      <Group justify="space-between" align="baseline" px="lg" pt="md" pb="xs">
        <Title order={3} fz={18}>
          Rules applied
        </Title>
        <Text size="sm" c="dimmed">
          Newest first · a later rule for the same group replaces the earlier one
        </Text>
      </Group>
      {page.changes.length === 0 ? (
        <Text c="dimmed" px="lg" pb="md">
          No rules applied in {page.review_cycle.name} yet.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={800}>
          <Table verticalSpacing="sm" horizontalSpacing="lg" aria-label="Rules applied">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Applied</Table.Th>
                <Table.Th>Country</Table.Th>
                <Table.Th>Department</Table.Th>
                <Table.Th>Rating</Table.Th>
                <Table.Th ta="right">Raise</Table.Th>
                <Table.Th ta="right">Promotion adds</Table.Th>
                <Table.Th>State</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {page.changes.map((rule) => (
                <Table.Tr key={rule.id} c={rule.current ? undefined : 'dimmed'}>
                  <Table.Td>
                    <Text size="sm">{rule.created_by}</Text>
                    <Text size="xs" c="dimmed">
                      {formatDate(rule.created_at.slice(0, 10))}
                    </Text>
                  </Table.Td>
                  <Table.Td>{name(page.countries, rule.country_id)}</Table.Td>
                  <Table.Td>{name(page.departments, rule.department_id)}</Table.Td>
                  <Table.Td>
                    {level(rule.rating_level_id)?.score} · {level(rule.rating_level_id)?.label}
                  </Table.Td>
                  <Table.Td ta="right" fw={600}>
                    {percent(rule.raise_percent)}
                  </Table.Td>
                  <Table.Td ta="right">
                    {rule.promotion_extra_percent === null ? '—' : `+${percent(rule.promotion_extra_percent)}`}
                  </Table.Td>
                  <Table.Td>
                    <Badge size="sm" variant="light" color={rule.current ? 'green' : 'gray'} tt="none">
                      {rule.current ? 'In force' : 'Replaced'}
                    </Badge>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Paper>
  )
}
