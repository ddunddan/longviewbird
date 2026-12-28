/** Hands a file made in the browser to the visitor. */
export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // An iPhone asks first and only reads the file after the answer.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
