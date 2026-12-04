// Browser plumbing for saving generated text as a file. Kept out of src/lib/ because it
// touches the DOM and URL APIs.

/** Saves `text` as a download named `fileName`, via a temporary object URL. */
export function downloadFile(text: string, fileName: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  // Revoke on the next task: some browsers still read the URL just after click().
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
