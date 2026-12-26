import { Paper, Table, Text, Title, UnstyledButton } from '@mantine/core'

import type { Added, Country, RaiseRulesPage } from '../../api/raiseRules'
import { formatDateTime } from '../../lib/format'
import { forCountry, overrideId } from './ruleSet'


// The audit: one row per rule in force (the default, then each country's
// own numbers and overrides), with who set it and when. Clicking a row
// opens its tab and shows that rule above.
type Props = { set: RaiseRulesPage['rule_set']; countries: Country[]; onPick: (tab: string, id: string) => void }

export function RuleAudit({ set, countries, onPick }: Props) {
  const rows: { tab: string; id: string; name: string; added?: Added }[] = set
    ? [
        { tab: 'default', id: 'rule-default', name: 'Default', added: set.default_added },
        ...countries.flatMap((c) => {
          const own = forCountry(set, c.id)
          const tab = String(c.id)
          return [
            ...own.countries.slice(0, 1).map((line) => ({ tab, id: `rule-country-${c.id}`, name: c.name, added: line.added })),
            ...own.exceptions.map((line, i) => ({ tab, id: overrideId(c.id, i), name: `${c.name} · Override ${i + 1}`, added: line.added })),
          ]
        }),
      ]
    : []

  return (
    <Paper withBorder radius="md">
      <Title order={3} fz={18} px="lg" pt="md" pb="xs">
        Audit
      </Title>
      {rows.length === 0 ? (
        <Text c="dimmed" px="lg" pb="md">
          No rules applied yet.
        </Text>
      ) : (
        <Table verticalSpacing="sm" horizontalSpacing="lg" highlightOnHover aria-label="Audit">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Rule</Table.Th>
              <Table.Th>Set by</Table.Th>
              <Table.Th>When</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((row) => (
              <Table.Tr key={row.id} onClick={() => onPick(row.tab, row.id)} style={{ cursor: 'pointer' }}>
                <Table.Td>
                  <UnstyledButton c="grape.8" fw={600}>
                    {row.name}
                  </UnstyledButton>
                </Table.Td>
                <Table.Td>{row.added?.by ?? '—'}</Table.Td>
                <Table.Td>{row.added ? formatDateTime(row.added.at) : '—'}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Paper>
  )
}
