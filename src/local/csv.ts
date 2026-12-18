import { isValidWeight, parseIsoDate, round2 } from '../state/scoring'
import { maxEntries } from '../state/migrate'
import type { CsvSignal } from '../state/merge'

export const maxCsvBytes = 1_000_000

export const requiredColumns = ['name', 'category', 'mentions', 'evidence'] as const
export const optionalColumns = ['source', 'date', 'weight'] as const

export type CsvRecord = {
  // The line of the file the record starts on, counting from 1.
  line: number
  cells: string[]
}

export type CsvTokens = {
  records: CsvRecord[]
  // Set when a quoted cell never closes: the line where it opened.
  unclosedQuoteLine?: number
}

// Splits CSV text into records. Handles a byte order mark, CRLF, LF and CR
// line ends, quoted cells with doubled quotes, and line breaks inside quotes.
// Lines with nothing on them are skipped. Line numbers are real file lines.
export function tokenizeCsv(input: string): CsvTokens {
  const text = input.replace(/^\uFEFF/, '')
  const records: CsvRecord[] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let cellWasQuoted = false
  // True when any cell of the record was quoted, so "" alone is not a blank line.
  let cellWasQuotedRecord = false
  let line = 1
  let recordLine = 1
  let quoteLine = 1
  let atRecordStart = true

  function endCell() {
    cells.push(cell)
    cell = ''
    cellWasQuoted = false
  }

  function endRecord() {
    endCell()
    const blank = cells.length === 1 && cells[0].trim() === '' && !cellWasQuotedRecord
    if (!blank) {
      records.push({ line: recordLine, cells })
    }
    cells = []
    atRecordStart = true
    cellWasQuotedRecord = false
  }

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]

    if (atRecordStart) {
      recordLine = line
      atRecordStart = false
    }

    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        if (char === '\n') line += 1
        else if (char === '\r' && text[index + 1] !== '\n') line += 1
        cell += char
      }
      continue
    }

    if (char === '"' && cell === '' && !cellWasQuoted) {
      quoted = true
      cellWasQuoted = true
      cellWasQuotedRecord = true
      quoteLine = line
    } else if (char === ',') {
      endCell()
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      endRecord()
      line += 1
    } else {
      cell += char
    }
  }

  if (quoted) {
    return { records, unclosedQuoteLine: quoteLine }
  }
  if (!atRecordStart) {
    endRecord()
  }

  return { records, unclosedQuoteLine: undefined }
}

export type SkippedRow = { line: number; reason: string }

export type CsvParseResult =
  | {
      ok: true
      rows: CsvSignal[]
      skipped: SkippedRow[]
      // Columns in the file that SignalDesk does not read.
      ignoredColumns: string[]
      // Data rows in the file, good and bad.
      rowCount: number
    }
  | { ok: false; error: string }

const headerHelp = `Expected a header row of name,category,mentions,evidence, with optional source, date and weight columns.`

// Cells that start with = + - or @ are written with a leading apostrophe by
// Export ranking so a spreadsheet does not run them as a formula. Reading
// removes that apostrophe again.
const formulaGuard = /^'(?='*[=+\-@])/

export function unguardCell(value: string) {
  return value.replace(formulaGuard, '')
}

export function guardCell(value: string) {
  return /^'*[=+\-@]/.test(value) ? `'${value}` : value
}

function problem(line: number, reason: string): SkippedRow {
  return { line, reason }
}

// Reads signals from CSV text. A few bad rows are skipped and reported with
// their line numbers; a bad header, or a file where half the rows or more are
// bad, is refused whole so nothing is merged from a file that is mostly wrong.
export function parseSignalCsv(text: string): CsvParseResult {
  if (text.length > maxCsvBytes) {
    return { ok: false, error: 'The file is larger than 1 MB, so it was not read.' }
  }

  const { records, unclosedQuoteLine } = tokenizeCsv(text)

  if (unclosedQuoteLine !== undefined) {
    return {
      ok: false,
      error: `A quoted cell opened on line ${unclosedQuoteLine} is never closed. Add the closing quote or remove the stray one.`,
    }
  }
  if (records.length === 0) {
    return { ok: false, error: `The file is empty. ${headerHelp}` }
  }

  const [header, ...dataRecords] = records
  const columns = header.cells.map((cell) => cell.trim().toLowerCase())
  const known: ReadonlySet<string> = new Set([...requiredColumns, ...optionalColumns])
  const missing = requiredColumns.filter((column) => !columns.includes(column))

  if (missing.length > 0) {
    const found = columns.filter(Boolean).join(', ') || 'none'
    return {
      ok: false,
      error: `Line ${header.line} is missing the column${missing.length === 1 ? '' : 's'} ${missing.join(', ')}. Found: ${found}. ${headerHelp}`,
    }
  }

  const repeated = columns.find((column, index) => known.has(column) && columns.indexOf(column) !== index)
  if (repeated) {
    return { ok: false, error: `Line ${header.line} lists the column ${repeated} more than once.` }
  }

  if (dataRecords.length === 0) {
    return { ok: false, error: `The file has a header on line ${header.line} but no rows under it.` }
  }
  if (dataRecords.length > maxEntries) {
    return {
      ok: false,
      error: `The file has ${dataRecords.length} rows. A workspace holds at most ${maxEntries} signals, so split the file.`,
    }
  }

  const ignoredColumns = header.cells
    .map((cell) => cell.trim())
    .filter((cell, index) => cell !== '' && !known.has(columns[index]))
  const at = (cells: string[], column: string) => {
    const index = columns.indexOf(column)
    return index === -1 ? undefined : unguardCell((cells[index] ?? '').trim())
  }

  const rows: CsvSignal[] = []
  const skipped: SkippedRow[] = []
  const linesByName = new Map<string, number>()

  for (const record of dataRecords) {
    const { line, cells } = record

    if (cells.length > columns.length) {
      skipped.push(problem(line, `has ${cells.length} cells but the header has ${columns.length}`))
      continue
    }

    const name = at(cells, 'name') ?? ''
    const category = at(cells, 'category') ?? ''
    const mentionsText = at(cells, 'mentions') ?? ''
    const evidence = at(cells, 'evidence') ?? ''
    const source = at(cells, 'source')
    const date = at(cells, 'date')
    const weightText = at(cells, 'weight')

    let reason: string | undefined
    if (!name) reason = 'name is empty'
    else if (name.length > 120) reason = 'name is longer than 120 characters'
    else if (!category) reason = 'category is empty'
    else if (category.length > 40) reason = 'category is longer than 40 characters'
    else if (!/^\d+$/.test(mentionsText) || Number(mentionsText) < 1 || Number(mentionsText) > 1_000_000) {
      reason = `mentions must be a whole number from 1 to 1000000, found "${mentionsText}"`
    } else if (!evidence) reason = 'evidence is empty'
    else if (evidence.length > 2000) reason = 'evidence is longer than 2000 characters'
    else if (source && source.length > 200) reason = 'source is longer than 200 characters'
    else if (date && parseIsoDate(date) === undefined) {
      reason = `date must be a real date written YYYY-MM-DD, found "${date}"`
    } else if (weightText && !(/^\d+(\.\d+)?$/.test(weightText) && isValidWeight(Number(weightText)))) {
      reason = `weight must be a number above 0 and at most 100, found "${weightText}"`
    }

    const key = name.toLowerCase()
    if (!reason && linesByName.has(key)) {
      reason = `name "${name}" already appears on line ${linesByName.get(key)}`
    }

    if (reason) {
      skipped.push(problem(line, reason))
      continue
    }

    linesByName.set(key, line)
    const row: CsvSignal = { name, category, mentions: Number(mentionsText), evidence }
    if (source) row.source = source
    if (date) row.date = date
    if (weightText) row.weight = round2(Number(weightText))
    rows.push(row)
  }

  // Half the rows or more being bad points at the wrong file or the wrong columns.
  if (rows.length === 0 || skipped.length * 2 >= dataRecords.length) {
    const first = skipped[0]
    return {
      ok: false,
      error: `${skipped.length} of ${dataRecords.length} rows have problems, so nothing was read. First problem: line ${first.line} ${first.reason}.`,
    }
  }

  return { ok: true, rows, skipped, ignoredColumns, rowCount: dataRecords.length }
}
