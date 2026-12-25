import { AppShell, Container, Group, Stack, Text, Title, UnstyledButton } from '@mantine/core'
import type { MouseEvent } from 'react'

import { Logo } from './components/Logo'
import { ProfileMenu } from './components/ProfileMenu'
import { EmployeePage } from './features/employee/EmployeePage'
import { EmployeesPage } from './features/employees/EmployeesPage'
import { OverviewPage } from './features/overview/OverviewPage'
import { RoundPage } from './features/rounds/RoundPage'
import { ReviewPage } from './features/rounds/ReviewPage'
import { RoundsPage } from './features/rounds/RoundsPage'
import { RaiseRulesPage } from './features/rules/RaiseRulesPage'
import { Link } from './lib/Link'
import { navigate, useRoute } from './lib/router'

export default function App() {
  const route = useRoute()

  return (
    <AppShell header={{ height: 60 }} padding="md">
      <AppShell.Header>
        <Container size="xl" h="100%">
          <Group h="100%" justify="space-between">
            <Group gap="xl" wrap="nowrap">
              <Logo />
              <Group gap={4} component="nav" aria-label="Main" visibleFrom="sm">
                <NavItem to="/overview" label="Overview" active={route.name === 'overview'} />
                <NavItem to="/" label="People & salaries" active={route.name === 'list' || route.name === 'employee'} />
                <NavItem to="/cycles" label="Appraisal cycles" active={route.name === 'rounds' || route.name === 'round' || route.name === 'round_review'} />
                <NavItem to="/appraisal-rules" label="Appraisal rules" active={route.name === 'raise_rules'} />
              </Group>
            </Group>
            <ProfileMenu />
          </Group>
        </Container>
      </AppShell.Header>
      <AppShell.Main>
        <Container size="xl">
          {route.name === 'list' && <EmployeesPage />}
          {route.name === 'employee' && <EmployeePage key={route.id} id={route.id} />}
          {route.name === 'raise_rules' && <RaiseRulesPage />}
          {route.name === 'rounds' && <RoundsPage />}
          {route.name === 'overview' && <OverviewPage />}
          {route.name === 'round' && <RoundPage key={route.id} id={route.id} />}
          {route.name === 'round_review' && <ReviewPage key={route.id} id={route.id} />}
          {route.name === 'not_found' && <NotFound />}
        </Container>
      </AppShell.Main>
    </AppShell>
  )
}

// A header link that switches screens in place, marked when it is the
// screen you are on.
function NavItem({ to, label, active }: { to: string; label: string; active: boolean }) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(to)
  }
  return (
    <UnstyledButton
      component="a"
      href={to}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      px="sm"
      py={6}
      fz="sm"
      fw={active ? 700 : 500}
      c={active ? 'grape.8' : 'dimmed'}
      bg={active ? 'grape.0' : undefined}
      style={{ borderRadius: 8 }}
    >
      {label}
    </UnstyledButton>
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
