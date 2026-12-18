import { AppShell, Container, Group, Text } from '@mantine/core'

export default function App() {
  return (
    <AppShell header={{ height: 60 }} padding="md">
      <AppShell.Header>
        <Container size="xl" h="100%">
          <Group h="100%" justify="space-between">
            <Text fw={700} size="lg">ACME Salary</Text>
            <Text size="sm" c="dimmed">HR Manager</Text>
          </Group>
        </Container>
      </AppShell.Header>
      <AppShell.Main>
        <Container size="xl" />
      </AppShell.Main>
    </AppShell>
  )
}
