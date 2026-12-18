import { AppShell, Container, Group, Text } from '@mantine/core'

import { Logo } from './components/Logo'
import { EmployeesPage } from './features/employees/EmployeesPage'

export default function App() {
  return (
    <AppShell header={{ height: 60 }} padding="md">
      <AppShell.Header>
        <Container size="xl" h="100%">
          <Group h="100%" justify="space-between">
            <Logo />
            <Text size="sm" c="dimmed">HR Manager</Text>
          </Group>
        </Container>
      </AppShell.Header>
      <AppShell.Main>
        <Container size="xl">
          <EmployeesPage />
        </Container>
      </AppShell.Main>
    </AppShell>
  )
}
