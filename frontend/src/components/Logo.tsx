import { Group, Text } from '@mantine/core'

export function Logo() {
  return (
    <Group gap={10} wrap="nowrap">
      <img src="/logo.svg" alt="" width={32} height={32} />
      <Text fw={800} size="lg" lts={0.5}>
        ACME <Text span fw={400} c="dimmed">Salary Manager</Text>
      </Text>
    </Group>
  )
}
