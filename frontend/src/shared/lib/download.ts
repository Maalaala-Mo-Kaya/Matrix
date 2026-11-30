/**
 * Saves text as a file in the browser's download folder. Throws when the
 * browser refuses (the caller shows E5.2 with a retry).
 */
export function downloadText(fileName: string, text: string, type = 'text/csv') {
  // A BOM so Excel opens UTF-8 names (ñ, é) correctly.
  const url = URL.createObjectURL(new Blob([type === 'text/csv' ? '﻿' : '', text], { type }))
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}
