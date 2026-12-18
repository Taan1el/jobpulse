export const REVOKE_DELAY_MS = 10_000

export function downloadFile(name: string, content: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Keep the object URL alive until the browser has started the download; large files can take a moment to begin.
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
}

// FileReader instead of File.text(), which some test environments lack.
export function readFileText(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })
}
