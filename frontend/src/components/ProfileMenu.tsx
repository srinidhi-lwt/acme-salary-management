import { Avatar, Group, Menu, Text, UnstyledButton } from '@mantine/core'

// Sign-in is deliberately out of scope for now (see docs/01-requirements.md),
// so Profile does nothing yet and Log out is shown but disabled.
export function ProfileMenu() {
  return (
    <Menu position="bottom-end" width={220} shadow="md">
      <Menu.Target>
        <UnstyledButton aria-label="Open profile menu">
          <Group gap="xs" wrap="nowrap">
            <Avatar color="grape" radius="xl" size={34}>HR</Avatar>
            <Text size="sm" fw={500} visibleFrom="xs">HR Manager</Text>
          </Group>
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Signed in as HR Manager</Menu.Label>
        <Menu.Item>Profile</Menu.Item>
        <Menu.Divider />
        <Menu.Item disabled title="Sign-in comes in a later version">Log out</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}
