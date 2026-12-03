/** Saves a Blob in the browser's download folder. Throws when the browser refuses. */
export function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Saves text as a file in the browser's download folder. Throws when the
 * browser refuses (the caller shows E5.2 with a retry).
 */
export function downloadText(fileName: string, text: string, type = 'text/csv') {
  // A BOM so Excel opens UTF-8 names (ñ, é) correctly.
  downloadBlob(fileName, new Blob([type === 'text/csv' ? '﻿' : '', text], { type }))
}
