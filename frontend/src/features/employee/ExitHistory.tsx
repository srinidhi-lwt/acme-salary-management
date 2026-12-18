import { Badge, Group, Paper, Stack, Text, Title } from '@mantine/core'

import type { ExitEvent } from '../../api/employeeDetails'
import { formatDate } from '../../lib/format'

// Every exit recorded or cancelled for this person, newest first. Nothing
// here is ever changed or deleted, so it is the exit audit trail.
export function ExitHistory({ events }: { events: ExitEvent[] }) {
  if (events.length === 0) return null

  return (
    <Paper withBorder radius="md" p="lg">
      <Title order={4}>Exit history</Title>
      <Text size="sm" c="dimmed" mb="sm">
        Every exit recorded or cancelled, as saved. Nothing here is changed or deleted.
      </Text>
      <Stack gap={0}>
        {[...events].reverse().map((event) => (
          <Group
            key={event.id}
            gap="md"
            py="sm"
            wrap="nowrap"
            align="flex-start"
            style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}
          >
            <Badge
              variant="light"
              color={event.kind === 'recorded' ? 'orange' : 'gray'}
              c={event.kind === 'recorded' ? 'orange.9' : 'gray.8'}
              tt="none"
              w={140}
              style={{ flexShrink: 0 }}
            >
              {event.kind === 'recorded' ? 'Exit recorded' : 'Exit cancelled'}
            </Badge>
            <div style={{ flex: 1 }}>
              <Text size="sm" fw={500}>
                {event.kind === 'recorded' && event.last_working_day
                  ? `Last working day ${formatDate(event.last_working_day)}${event.let_go ? ' · let go, or contract ended' : ''}`
                  : 'Exit cancelled: back to Active'}
              </Text>
              {event.note && (
                <Text size="sm" c="dimmed">
                  “{event.note}”
                </Text>
              )}
            </div>
            <Text size="sm" c="dimmed" ta="right" style={{ flexShrink: 0 }}>
              {event.recorded_by}
              <br />
              {formatDate(event.recorded_on)}
            </Text>
          </Group>
        ))}
      </Stack>
    </Paper>
  )
}
