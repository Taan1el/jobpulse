import { describe, expect, it } from 'vitest'
import { guardCell, parseSignalCsv, tokenizeCsv, unguardCell } from './csv'

const header = 'name,category,mentions,evidence'

describe('tokenizeCsv', () => {
  it('reads CRLF, LF and CR line ends the same way', () => {
    const expected = [
      { line: 1, cells: ['a', 'b'] },
      { line: 2, cells: ['c', 'd'] },
    ]

    expect(tokenizeCsv('a,b\r\nc,d').records).toEqual(expected)
    expect(tokenizeCsv('a,b\nc,d\n').records).toEqual(expected)
    expect(tokenizeCsv('a,b\rc,d\r').records).toEqual(expected)
  })

  it('drops a byte order mark at the start of the file', () => {
    expect(tokenizeCsv('\uFEFFname,category').records[0].cells).toEqual(['name', 'category'])
  })

  it('reads quoted cells with commas, doubled quotes and line breaks', () => {
    const { records } = tokenizeCsv('a,"one, two","say ""hi""","line1\r\nline2"\nz,y,x,w')

    expect(records[0].cells).toEqual(['a', 'one, two', 'say "hi"', 'line1\r\nline2'])
    // The line break inside the quotes counts, so the next record starts on line 3.
    expect(records[1]).toEqual({ line: 3, cells: ['z', 'y', 'x', 'w'] })
  })

  it('skips blank lines but keeps real line numbers', () => {
    const { records } = tokenizeCsv('a,b\n\n   \nc,d\n')

    expect(records.map((record) => record.line)).toEqual([1, 4])
  })

  it('keeps empty cells and a quoted empty cell', () => {
    expect(tokenizeCsv('a,,c\n"",x,').records.map((record) => record.cells)).toEqual([
      ['a', '', 'c'],
      ['', 'x', ''],
    ])
  })

  it('reports the line where an unclosed quote opened', () => {
    expect(tokenizeCsv('a,b\nc,"never closed\nd,e').unclosedQuoteLine).toBe(2)
  })
})

describe('parseSignalCsv', () => {
  it('reads the required columns and the optional ones', () => {
    const result = parseSignalCsv(
      `name,category,mentions,evidence,source,date,weight\nSlow export,Issue,3,Two tickets,Support inbox,2026-12-01,1.256\n`,
    )

    expect(result).toEqual({
      ok: true,
      rows: [
        {
          name: 'Slow export',
          category: 'Issue',
          mentions: 3,
          evidence: 'Two tickets',
          source: 'Support inbox',
          date: '2026-12-01',
          weight: 1.26,
        },
      ],
      skipped: [],
      ignoredColumns: [],
      rowCount: 1,
    })
  })

  it('matches header names ignoring case, spacing and order, and lists columns it does not read', () => {
    const result = parseSignalCsv(
      '\uFEFF Evidence , NAME ,Mentions,Category,Score\r\nTwo tickets,Slow export,3,Issue,9\r\n',
    )

    expect(result).toMatchObject({
      ok: true,
      rows: [{ name: 'Slow export', category: 'Issue', mentions: 3, evidence: 'Two tickets' }],
      ignoredColumns: ['Score'],
    })
  })

  it('refuses a file whose header lacks a required column and names what it found', () => {
    expect(parseSignalCsv('title,count\nA,1\n')).toEqual({
      ok: false,
      error:
        'Line 1 is missing the columns name, category, mentions, evidence. Found: title, count. Expected a header row of name,category,mentions,evidence, with optional source, date and weight columns.',
    })
    expect(parseSignalCsv('name,category,mentions\nA,B,1\n')).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^Line 1 is missing the column evidence\./),
    })
  })

  it('refuses a repeated column, an empty file and a header with no rows', () => {
    expect(parseSignalCsv(`${header},name\nA,B,1,e,A\n`)).toMatchObject({
      ok: false,
      error: 'Line 1 lists the column name more than once.',
    })
    expect(parseSignalCsv('')).toMatchObject({ ok: false, error: expect.stringMatching(/^The file is empty/) })
    expect(parseSignalCsv(`${header}\n`)).toEqual({
      ok: false,
      error: 'The file has a header on line 1 but no rows under it.',
    })
  })

  it('skips a minority of bad rows and reports each with its real line number', () => {
    const text = [
      header, // line 1
      'Good one,Issue,3,Two tickets', // 2
      '', // 3
      'Bad count,Issue,many,Evidence', // 4
      '"Multi',
      'line name",Issue,2,"Evidence', // 5-6 start on line 5
      'across lines"', // 7
      ',Issue,2,No name', // 8
      'Fine,Request,1,Asked once', // 9
      'Good one,Issue,4,Repeated name', // 10
      'Far too many,Issue,1,e,extra', // 11
      'Fourth good,Idea,5,Evidence', // 12
      'Fifth good,Idea,5,Evidence', // 13
      'Sixth good,Idea,5,Evidence', // 14
      'Seventh good,Idea,5,Evidence', // 15
    ].join('\n')

    const result = parseSignalCsv(text)

    expect(result.ok).toBe(true)
    expect(result.ok && result.rows.map((row) => row.name)).toEqual([
      'Good one',
      'Multi\nline name',
      'Fine',
      'Fourth good',
      'Fifth good',
      'Sixth good',
      'Seventh good',
    ])
    expect(result.ok && result.skipped).toEqual([
      { line: 4, reason: 'mentions must be a whole number from 1 to 1000000, found "many"' },
      { line: 8, reason: 'name is empty' },
      { line: 10, reason: 'name "Good one" already appears on line 2' },
      { line: 11, reason: 'has 5 cells but the header has 4' },
    ])
  })

  it('reports bad dates and weights with the value found', () => {
    const result = parseSignalCsv(
      `${header},date,weight\nA,x,1,e,2026-02-30,\nB,x,1,e,,0\nC,x,1,e,2026-01-05,2\nD,x,1,e,,\nE,x,1,e,,\n`,
    )

    expect(result.ok && result.skipped).toEqual([
      { line: 2, reason: 'date must be a real date written YYYY-MM-DD, found "2026-02-30"' },
      { line: 3, reason: 'weight must be a number above 0 and at most 100, found "0"' },
    ])
  })

  it('refuses the whole file when half the rows or more are bad', () => {
    const result = parseSignalCsv(`${header}\nGood,Issue,1,e\nBad,Issue,x,e\n`)

    expect(result).toEqual({
      ok: false,
      error:
        '1 of 2 rows have problems, so nothing was read. First problem: line 3 mentions must be a whole number from 1 to 1000000, found "x".',
    })
  })

  it('refuses a file with too many rows or too many bytes', () => {
    const many = Array.from({ length: 501 }, (_, index) => `Signal ${index},Issue,1,e`).join('\n')

    expect(parseSignalCsv(`${header}\n${many}`)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/501 rows\. A workspace holds at most 500/),
    })
    expect(parseSignalCsv(' '.repeat(1_000_001))).toMatchObject({ ok: false })
  })

  it('names the line of an unclosed quote', () => {
    expect(parseSignalCsv(`${header}\nA,x,1,"open\nB,x,1,e\n`)).toEqual({
      ok: false,
      error:
        'A quoted cell opened on line 2 is never closed. Add the closing quote or remove the stray one.',
    })
  })

  it('removes the apostrophe that Export ranking puts before cells that look like formulas', () => {
    expect(guardCell('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(guardCell('-3 errors')).toBe("'-3 errors")
    expect(guardCell("'-quoted")).toBe("''-quoted")
    expect(guardCell('plain')).toBe('plain')
    for (const value of ['=SUM(A1)', '-3 errors', "'-quoted", "'plain", 'plain', '@home']) {
      expect(unguardCell(guardCell(value))).toBe(value)
    }
  })
})
