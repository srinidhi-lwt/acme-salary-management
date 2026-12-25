import { Button } from '@mantine/core'

// Downloads a list as a file that opens in Excel. A plain link: the browser
// saves it, named by the server.
export function DownloadButton({ href, disabled = false }: { href: string; disabled?: boolean }) {
  if (disabled) {
    return (
      <Button variant="default" disabled>
        Download to Excel
      </Button>
    )
  }
  return (
    <Button variant="default" component="a" href={href} download>
      Download to Excel
    </Button>
  )
}
