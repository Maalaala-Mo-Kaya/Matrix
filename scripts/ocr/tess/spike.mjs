// Tesseract.js spike: read the sample prospectus photos, rebuild the tables from word
// boxes and check every table's unit sum against the total printed under it.
// Usage: node spike.mjs <samples_dir> <out_dir>
import { createWorker, PSM } from 'tesseract.js'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const [samples, out] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })

const CODE = /^[A-Z]{2,6}\d{4}[A-Z]?$/
const isNum = (t) => /^\(?\d{1,2}\)?$/.test(t)
const YEAR = { FIRST: 1, SECOND: 2, THIRD: 3, FOURTH: 4 }

function lines(words, widthMid) {
  const cols = [[], []]
  for (const w of words) cols[(w.bbox.x0 + w.bbox.x1) / 2 < widthMid ? 0 : 1].push(w)
  return cols.map((col) => {
    col.sort((a, b) => a.bbox.y0 - b.bbox.y0)
    const rows = []
    for (const w of col) {
      const cy = (w.bbox.y0 + w.bbox.y1) / 2
      const last = rows[rows.length - 1]
      if (last && Math.abs(cy - last.cy) < (w.bbox.y1 - w.bbox.y0) * 0.6) {
        last.words.push(w)
        last.cy = (last.cy * (last.words.length - 1) + cy) / last.words.length
      } else rows.push({ cy, words: [w] })
    }
    return rows.map((r) => r.words.sort((a, b) => a.bbox.x0 - b.bbox.x0).map((w) => w.text.replace(/[|_]/g, '').trim()).filter(Boolean))
  })
}

function parse(columns) {
  const tables = []
  for (const col of columns) {
    let table = null
    for (const toks of col) {
      const text = toks.join(' ').toUpperCase()
      const y = text.match(/(FIRST|SECOND|THIRD|FOURTH)\s*YEAR/)
      const s = text.match(/(FIRST|SECOND)\s*SEMESTER|(FIRST|SECOND)\s*SEMES/)
      if (y) {
        table = { year: YEAR[y[1]], semester: null, rows: [], printed: null }
        tables.push(table)
      }
      if (s && table) table.semester = (s[1] ?? s[2]) === 'FIRST' ? 1 : 2
      if (!table) continue
      const joined = toks.map((t) => t.replace(/\s/g, ''))
      const ci = joined.findIndex((t) => CODE.test(t.toUpperCase().replace(/O(?=\d)/g, '0')))
      const spaced = toks.length > 1 && /^[A-Z]{2,6}$/i.test(toks[0]) && /^\d{4}[A-Z]?$/.test(toks[1])
      const start = ci >= 0 ? ci : spaced ? 0 : -1
      if (start >= 0 && start <= 1) {
        const code = ci >= 0 ? joined[ci] : toks[0] + toks[1]
        const rest = toks.slice(ci >= 0 ? ci + 1 : 2)
        let k = -1
        for (let i = 0; i + 2 < rest.length; i++) if (isNum(rest[i]) && isNum(rest[i + 1]) && isNum(rest[i + 2])) { k = i; break }
        table.rows.push(k >= 0
          ? { code, title: rest.slice(0, k).join(' '), lec: rest[k], lab: rest[k + 1], units: rest[k + 2], ok: true }
          : { code, title: rest.join(' '), ok: false })
      } else {
        const m = text.replace(/\s/g, '').match(/^(\d{1,2})(?:\((\d{1,2})\))?$/)
        if (m && table.rows.length > 0 && table.printed === null) table.printed = Number(m[1])
      }
    }
  }
  return tables
}

const sum = (rows) => rows.filter((r) => r.ok && !r.units.startsWith('(')).reduce((a, r) => a + Number(r.units.replace(/\D/g, '') || 0), 0)

const worker = await createWorker('eng')
await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' })
const SCALE = Number(process.env.OCR_SCALE ?? 3)
const report = ['# Tesseract spike report', '', '| image | seconds | words | tables | rows read | rows with lec/lab/units | tables whose unit sum = printed total |', '|---|---|---|---|---|---|---|']
const detail = []
for (const file of fs.readdirSync(samples).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort()) {
  const t0 = Date.now()
  // Photos are small and skewed: enlarge, grey, stretch contrast, then read each half of the page on its own.
  const src = sharp(path.join(samples, file)).rotate()
  const meta = await src.metadata()
  const half = Math.floor(meta.width / 2)
  const columns = []
  let text = ''
  let count = 0
  for (const [i, left] of [[0, 0], [1, half]]) {
    const buf = await sharp(path.join(samples, file)).rotate()
      .extract({ left, top: 0, width: i === 0 ? half : meta.width - half, height: meta.height })
      .resize({ width: (i === 0 ? half : meta.width - half) * SCALE }).grayscale().normalise().sharpen().png().toBuffer()
    const { data } = await worker.recognize(buf, {}, { blocks: true })
    const words = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
    columns.push(lines(words, Infinity)[0])
    text += data.text + String.fromCharCode(10)
    count += words.length
  }
  const words = { length: count }
  const data = { text }
  const tables = parse(columns)
  const rows = tables.flatMap((t) => t.rows)
  const complete = rows.filter((r) => r.ok).length
  const matched = tables.filter((t) => t.printed !== null && sum(t.rows) === t.printed).length
  report.push(`| ${file} | ${((Date.now() - t0) / 1000).toFixed(0)} | ${words.length} | ${tables.length} | ${rows.length} | ${complete} | ${matched} of ${tables.length} |`)
  fs.writeFileSync(path.join(out, file + '.txt'), data.text)
  fs.writeFileSync(path.join(out, file + '.json'), JSON.stringify(tables, null, 1))
  detail.push(`\n## ${file}\n`, ...tables.map((t) => `- Year ${t.year} sem ${t.semester ?? '?'}: ${t.rows.length} rows, units read ${sum(t.rows)}, printed ${t.printed ?? 'not found'}${t.printed !== null && sum(t.rows) === t.printed ? ' OK' : ''}`))
  fs.writeFileSync(path.join(out, 'report.md'), [...report, ...detail].join('\n'))
}
await worker.terminate()
fs.writeFileSync(path.join(out, 'report.md'), [...report, ...detail].join('\n'))
