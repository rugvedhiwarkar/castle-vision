import { describe, expect, it } from 'vitest'
import { tableName } from '../../src/lib/chess/syzygy/material.ts'
import { COURSE_ENDINGS, materialClosure } from './syzygyFiles.ts'

describe('materialClosure', () => {
  it('follows captures and promotions', () => {
    expect(materialClosure(['KPvK'])).toEqual(['KBvK', 'KNvK', 'KPvK', 'KQvK', 'KRvK'])
    expect(materialClosure(['KRvKP'])).toContain('KRvKN')
  })

  it('follows underpromotions into endings of up to four pieces, or pawnless ones from a course ending', () => {
    const closure = materialClosure(['KRPvKR', 'KPPvKP'])
    expect(closure).toContain('KQRvKR')
    expect(closure).toContain('KRNvKR')
    expect(closure).not.toContain('KNPvKP')
    // KPPvKP → KQPvKQ → an underpromotion there is two steps from the course ending.
    expect(closure).not.toContain('KQNvKQ')
  })

  it('contains every course ending and only names in table order', () => {
    const closure = materialClosure(COURSE_ENDINGS)
    for (const ending of COURSE_ENDINGS) expect(closure).toContain(ending)
    for (const name of closure) expect(tableName(name)).toBe(name)
    expect(closure).not.toContain('KRPvKB')
  })
})
