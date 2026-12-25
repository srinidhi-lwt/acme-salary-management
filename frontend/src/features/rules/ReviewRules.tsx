import { Badge, Button, Group, Modal, Stack, Table, Tabs, Text } from '@mantine/core'
import { useState } from 'react'

import type { RaiseRulesPage, RuleSet } from '../../api/raiseRules'
import { formatMoney } from '../../lib/format'
import type { Tile } from './ruleSet'
import { countryRules, percent } from './ruleSet'
import { RatingChip } from './DefaultRow'

type Lists = Pick<RaiseRulesPage, 'rating_levels' | 'countries' | 'departments'>

type Props = {
  opened: boolean
  cycleName: string
  set: RuleSet
  lists: Lists
  saving: boolean
  onBack: () => void
  onSave: () => void
}

const columns = ['Raise', 'If promoted', 'Variable pay', 'RSUs'] as const

// The four parts of what a rating gets, as shown in the table; "–" for none.
const cells = (t: Tile) => [
  percent(t.raise),
  t.promo === null ? '–' : `+${percent(t.promo)}`,
  t.pay ? formatMoney(t.pay, t.currency) : '–',
  t.rsu ? formatMoney(t.rsu, t.currency) : '–',
]

// Before saving: one table per country, every rating for every department,
// with any department that gets something else under its rating and the
// parts that differ in purple. No people counts.
export function ReviewRules({ opened, cycleName, set, lists, saving, onBack, onSave }: Props) {
  const [country, setCountry] = useState<string | null>(String(lists.countries[0]?.id ?? ''))
  const level = (id: number) => lists.rating_levels.find((l) => l.id === id)!
  const department = (id: number) => lists.departments.find((d) => d.id === id)!.name

  return (
    <Modal
      opened={opened}
      onClose={onBack}
      size={900}
      title={`Review ${cycleName} rules before saving`}
      styles={{ title: { fontSize: 'var(--mantine-h3-font-size)', fontWeight: 700 } }}
    >
      <Stack gap="md">
        <Tabs value={country} onChange={setCountry}>
          <Tabs.List>
            {lists.countries.map((c) => (
              <Tabs.Tab key={c.id} value={String(c.id)}>
                {c.name}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {lists.countries.map((c) => (
            <Tabs.Panel key={c.id} value={String(c.id)} pt="md">
              <Text size="sm" c="dimmed" mb="xs">
                Purple = differs from every department
              </Text>
              <Table aria-label={`${c.name} rules`} verticalSpacing="xs" data-testid={`review-${c.name}`}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th w="34%">Who</Table.Th>
                    {columns.map((name) => (
                      <Table.Th key={name} ta="right">
                        {name}
                      </Table.Th>
                    ))}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {countryRules(set, lists, c.id).map((row) => {
                    const all = cells(row.all)
                    return [
                      <Table.Tr key={row.levelId} data-row="all">
                        <Table.Th scope="row" fw={400}>
                          <Group gap={10} wrap="nowrap">
                            <RatingChip score={level(row.levelId).score} index={lists.rating_levels.indexOf(level(row.levelId))} />
                            every department
                          </Group>
                        </Table.Th>
                        {all.map((value, i) => (
                          <Table.Td key={i} ta="right">
                            {value}
                          </Table.Td>
                        ))}
                      </Table.Tr>,
                      ...row.departments.map((d) => (
                        <Table.Tr key={`${row.levelId}-${d.departmentId}`} data-row="department">
                          <Table.Th scope="row" fw={400} pl={54}>
                            <Badge color="teal" variant="light" radius="sm" size="lg" tt="none" fw={600}>
                              {department(d.departmentId)}
                            </Badge>
                          </Table.Th>
                          {cells(d.tile).map((value, i) => (
                            <Table.Td
                              key={i}
                              ta="right"
                              c={value === all[i] ? 'dimmed' : 'grape.8'}
                              fw={value === all[i] ? undefined : 700}
                              data-differs={value !== all[i]}
                            >
                              {value}
                            </Table.Td>
                          ))}
                        </Table.Tr>
                      )),
                    ]
                  })}
                </Table.Tbody>
              </Table>
            </Tabs.Panel>
          ))}
        </Tabs>
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onBack}>
            Back to editing
          </Button>
          <Button onClick={onSave} loading={saving}>
            Save rules
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
