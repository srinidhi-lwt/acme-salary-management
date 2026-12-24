import { Paper, Table, Text, Title, UnstyledButton } from '@mantine/core'

import type { Added, RaiseRulesPage } from '../../api/raiseRules'

// "23 Dec 2026, 18:54" in the viewer's own time.
const when = (at: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(at))

// The audit: one row per rule in force (the default, then each override),
// with who set it and when. Clicking a row shows that rule above.
export function RuleAudit({ page, onPick }: { page: RaiseRulesPage; onPick: (id: string) => void }) {
  const set = page.rule_set
  const rows: { id: string; name: string; added?: Added }[] = set
    ? [
        { id: 'rule-default', name: 'Default', added: set.default_added },
        ...set.exceptions.map((line, i) => ({ id: `rule-override-${i + 1}`, name: `Override ${i + 1}`, added: line.added })),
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
              <Table.Tr key={row.id} onClick={() => onPick(row.id)} style={{ cursor: 'pointer' }}>
                <Table.Td>
                  <UnstyledButton onClick={() => onPick(row.id)} c="grape.8" fw={600}>
                    {row.name}
                  </UnstyledButton>
                </Table.Td>
                <Table.Td>{row.added?.by ?? '—'}</Table.Td>
                <Table.Td>{row.added ? when(row.added.at) : '—'}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Paper>
  )
}
