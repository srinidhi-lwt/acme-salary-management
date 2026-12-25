import { AppShell, Burger, Container, Group, Menu, Stack, Text, Title, UnstyledButton } from '@mantine/core'
import { useState } from 'react'
import type { MouseEvent } from 'react'

import { Logo } from './components/Logo'
import { ProfileMenu } from './components/ProfileMenu'
import { EmployeePage } from './features/employee/EmployeePage'
import { EmployeesPage } from './features/employees/EmployeesPage'
import { PayChangesPage } from './features/changes/PayChangesPage'
import { PayInsightsPage } from './features/insights/PayInsightsPage'
import { OverviewPage } from './features/overview/OverviewPage'
import { RoundPage } from './features/rounds/RoundPage'
import { ReviewPage } from './features/rounds/ReviewPage'
import { RoundsPage } from './features/rounds/RoundsPage'
import { RaiseRulesPage } from './features/rules/RaiseRulesPage'
import { Link } from './lib/Link'
import type { Route } from './lib/router'
import { navigate, useRoute } from './lib/router'

// The screens, in menu order, and the pages each one covers.
const SCREENS: { to: string; label: string; routes: Route['name'][] }[] = [
  { to: '/overview', label: 'Overview', routes: ['overview'] },
  { to: '/', label: 'People & salaries', routes: ['list', 'employee'] },
  { to: '/pay-insights', label: 'Pay insights', routes: ['pay_insights'] },
  { to: '/pay-changes', label: 'Pay changes', routes: ['pay_changes'] },
  { to: '/cycles', label: 'Appraisal cycles', routes: ['rounds', 'round', 'round_review'] },
  { to: '/appraisal-rules', label: 'Appraisal rules', routes: ['raise_rules'] },
]

export default function App() {
  const route = useRoute()

  return (
    <AppShell header={{ height: 60 }} padding="md">
      <AppShell.Header>
        <Container size="xl" h="100%">
          <Group h="100%" justify="space-between">
            <Group gap="xl" wrap="nowrap">
              <Logo />
              <Group gap={2} component="nav" aria-label="Main" visibleFrom="lg" wrap="nowrap">
                {SCREENS.map(({ to, label, routes }) => (
                  <NavItem key={to} to={to} label={label} active={routes.includes(route.name)} />
                ))}
              </Group>
            </Group>
            <Group gap="xs" wrap="nowrap">
              <ProfileMenu />
              <SmallScreenMenu current={route.name} />
            </Group>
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
          {route.name === 'pay_insights' && <PayInsightsPage />}
          {route.name === 'pay_changes' && <PayChangesPage />}
          {route.name === 'round' && <RoundPage key={route.id} id={route.id} />}
          {route.name === 'round_review' && <ReviewPage key={route.id} id={route.id} />}
          {route.name === 'not_found' && <NotFound />}
        </Container>
      </AppShell.Main>
    </AppShell>
  )
}

// The same links behind one button, where the header has no room for them.
function SmallScreenMenu({ current }: { current: Route['name'] }) {
  const [opened, setOpened] = useState(false)
  return (
    <Menu opened={opened} onChange={setOpened} position="bottom-end" width={220} shadow="md">
      <Menu.Target>
        <Burger opened={opened} hiddenFrom="lg" size="sm" aria-label="Menu" />
      </Menu.Target>
      <Menu.Dropdown>
        {SCREENS.map(({ to, label, routes }) => {
          const active = routes.includes(current)
          return (
            <Menu.Item
              key={to}
              py="sm"
              fw={active ? 700 : 500}
              c={active ? 'grape.8' : undefined}
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate(to)}
            >
              {label}
            </Menu.Item>
          )
        })}
      </Menu.Dropdown>
    </Menu>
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
