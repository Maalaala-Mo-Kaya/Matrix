import { parseCsv, toCsv } from './csv'
import { downloadBlob } from './download'

/** The two file formats every export and import offers. */
export type SheetFormat = 'csv' | 'xlsx'

export type Cell = string | number | null | undefined

export interface SheetSpec {
  /** Sheet tab name in the workbook (Excel only). */
  sheetName: string
  /** Header row first, then data rows. This sheet is what an import reads back. */
  rows: Cell[][]
  /** Optional "How to fill this in" lines, written to a second sheet (Excel only). */
  instructions?: string[]
}

const NAVY = 'FF1D3FA3'
const LINE = 'FFC9D1E2'
const INSTRUCTIONS_SHEET = 'Instructions'
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export const formatLabel = (format: SheetFormat) => (format === 'csv' ? 'CSV' : 'Excel')
export const fileExtension = (format: SheetFormat) => format

type ExcelModule = typeof import('exceljs')

/** exceljs is large, so it loads only when someone actually picks Excel. */
async function loadExcel(): Promise<ExcelModule> {
  const mod = (await import('exceljs')) as ExcelModule & { default?: ExcelModule }
  return mod.default ?? mod
}

const widthOf = (rows: Cell[][], column: number) =>
  Math.min(48, Math.max(10, ...rows.map((r) => String(r[column] ?? '').length + 2)))

async function buildWorkbook(spec: SheetSpec): Promise<Blob> {
  const Excel = await loadExcel()
  const book = new Excel.Workbook()
  book.creator = 'Sched Matrix'
  const sheet = book.addWorksheet(spec.sheetName.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] })

  const [header = [], ...body] = spec.rows
  sheet.addRow(header.map((h) => (h === null || h === undefined ? '' : h)))
  for (const row of body) sheet.addRow(row.map((v) => (v === null || v === undefined ? '' : v)))

  const border = { style: 'thin' as const, color: { argb: LINE } }
  sheet.columns = header.map((_, i) => ({ width: widthOf(spec.rows, i) }))
  sheet.eachRow((row, rowNumber) => {
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.border = { top: border, left: border, bottom: border, right: border }
      cell.alignment = { vertical: 'middle', wrapText: false }
      cell.font = rowNumber === 1 ? { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } } : { name: 'Calibri', size: 11 }
      if (rowNumber === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }
    })
  })
  sheet.getRow(1).height = 24
  if (header.length > 0) sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: header.length } }

  if (spec.instructions && spec.instructions.length > 0) {
    const notes = book.addWorksheet(INSTRUCTIONS_SHEET)
    notes.getColumn(1).width = 100
    spec.instructions.forEach((line, i) => {
      const cell = notes.addRow([line]).getCell(1)
      cell.alignment = { wrapText: true, vertical: 'top' }
      cell.font = i === 0 ? { name: 'Calibri', size: 14, bold: true, color: { argb: NAVY } } : { name: 'Calibri', size: 11 }
    })
  }
  const buffer = await book.xlsx.writeBuffer()
  return new Blob([buffer], { type: XLSX_TYPE })
}

/**
 * Saves a table as a CSV or a formatted Excel file and returns the file name.
 * The Excel file has a styled header, widths, a frozen header row and filters;
 * its first sheet reads back through `readTable`. Throws when the browser refuses.
 */
export async function downloadTable(baseName: string, format: SheetFormat, spec: SheetSpec): Promise<string> {
  const fileName = `${baseName}.${fileExtension(format)}`
  if (format === 'csv') {
    // A BOM so Excel opens UTF-8 names (ñ, é) correctly.
    downloadBlob(fileName, new Blob(['﻿', toCsv(spec.rows)], { type: 'text/csv' }))
  } else {
    downloadBlob(fileName, await buildWorkbook(spec))
  }
  return fileName
}

const isIso = (v: unknown): v is Date => v instanceof Date && !Number.isNaN(v.getTime())

function cellText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (isIso(value)) return value.toISOString().slice(0, 10)
  if (typeof value === 'object') {
    const v = value as { richText?: { text: string }[]; text?: unknown; result?: unknown }
    if (v.richText) return v.richText.map((t) => t.text).join('').trim()
    if (v.result !== undefined) return cellText(v.result)
    if (v.text !== undefined) return cellText(v.text)
    return ''
  }
  return String(value).trim()
}

/** Reads the first data sheet of an .xlsx as rows of trimmed text; empty rows are dropped. */
async function readWorkbook(file: File): Promise<string[][]> {
  const Excel = await loadExcel()
  const book = new Excel.Workbook()
  await book.xlsx.load(await file.arrayBuffer())
  const sheet = book.worksheets.find((s) => s.name !== INSTRUCTIONS_SHEET) ?? book.worksheets[0]
  if (!sheet) return []
  const rows: string[][] = []
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = []
    for (let c = 1; c <= sheet.columnCount; c++) cells.push(cellText(row.getCell(c).value))
    if (cells.some((c) => c !== '')) rows.push(cells)
  })
  return rows
}

/** The format a file name says it is, or null when it is neither CSV nor Excel. */
export function formatOfFile(file: File): SheetFormat | null {
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') return 'csv'
  if (/\.xlsx$/i.test(file.name) || file.type === XLSX_TYPE) return 'xlsx'
  return null
}

/** Reads a CSV or .xlsx file into rows of text (the header row first). */
export async function readTable(file: File): Promise<string[][]> {
  return formatOfFile(file) === 'xlsx' ? readWorkbook(file) : parseCsv(await file.text())
}
