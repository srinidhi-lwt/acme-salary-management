import { Avatar, Group, Menu, Text, UnstyledButton } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'

import { fetchMe } from '../api/me'
import { initials } from '../lib/format'

// The person the app acts as: the same name the pages show on what they
// record ("Set by Meera Iyer"). Sign-in is deliberately out of scope for now
// (see docs/01-requirements.md), so Profile does nothing yet and Log out is
// shown but disabled.
export function ProfileMenu() {
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe, staleTime: Infinity }).data
  const name = typeof me?.name === 'string' ? me.name : ''

  return (
    <Menu position="bottom-end" width={240} shadow="md">
      <Menu.Target>
        <UnstyledButton aria-label="Open profile menu">
          <Group gap="xs" wrap="nowrap">
            <Avatar color="grape" radius="xl" size={34}>
              {initials(name)}
            </Avatar>
            <div>
              <Text size="sm" fw={600} lh={1.2} visibleFrom="xs">
                {name}
              </Text>
              <Text size="xs" c="dimmed" lh={1.2} visibleFrom="xs">
                {me?.role}
              </Text>
            </div>
          </Group>
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>
          Signed in as {name}
          {me?.role ? ` · ${me.role}` : ''}
        </Menu.Label>
        <Menu.Item>Profile</Menu.Item>
        <Menu.Divider />
        <Menu.Item disabled title="Sign-in comes in a later version">
          Log out
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}
