import { Anchor } from '@mantine/core'
import type { AnchorProps } from '@mantine/core'
import type { MouseEvent, ReactNode } from 'react'

import { navigate } from './router'

type LinkProps = AnchorProps & { to: string; state?: unknown; children: ReactNode; 'aria-label'?: string }

// A real link (works with Ctrl/Cmd-click and "open in new tab") that
// switches screens in place on a plain click.
export function Link({ to, state, children, ...props }: LinkProps) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(to, state)
  }
  return (
    <Anchor href={to} onClick={onClick} {...props}>
      {children}
    </Anchor>
  )
}
