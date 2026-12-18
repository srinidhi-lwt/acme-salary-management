import { AppShell, Container, Group, Stack, Text, Title } from '@mantine/core'

import { Logo } from './components/Logo'
import { ProfileMenu } from './components/ProfileMenu'
import { EmployeePage } from './features/employee/EmployeePage'
import { EmployeesPage } from './features/employees/EmployeesPage'
import { Link } from './lib/Link'
import { useRoute } from './lib/router'

export default function App() {
  const route = useRoute()

  return (
    <AppShell header={{ height: 60 }} padding="md">
      <AppShell.Header>
        <Container size="xl" h="100%">
          <Group h="100%" justify="space-between">
            <Logo />
            <ProfileMenu />
          </Group>
        </Container>
      </AppShell.Header>
      <AppShell.Main>
        <Container size="xl">
          {route.name === 'list' && <EmployeesPage />}
          {route.name === 'employee' && <EmployeePage key={route.id} id={route.id} />}
          {route.name === 'not_found' && <NotFound />}
        </Container>
      </AppShell.Main>
    </AppShell>
  )
}

function NotFound() {
  return (
    <Stack align="center" gap="xs" py="xl">
      <Title order={2}>Page not found</Title>
      <Text c="dimmed">There is nothing at this address.</Text>
      <Link to="/">Go to People &amp; salaries</Link>
    </Stack>
  )
}
