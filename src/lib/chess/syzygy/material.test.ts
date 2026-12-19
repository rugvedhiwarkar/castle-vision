import { describe, expect, it } from 'vitest'
import { tableName } from './material'

describe('tableName', () => {
  it('puts the side with more pieces first', () => {
    expect(tableName('KRvKRP')).toBe('KRPvKR')
    expect(tableName('KvKQR')).toBe('KQRvK')
  })

  it('breaks ties by the strongest piece', () => {
    expect(tableName('KPvKR')).toBe('KRvKP')
    expect(tableName('KNvKB')).toBe('KBvKN')
  })

  it('orders the pieces within a side', () => {
    expect(tableName('KPRvKR')).toBe('KRPvKR')
  })

  it('rejects anything that is not a material balance', () => {
    expect(() => tableName('KQK')).toThrow('Not a material balance')
    expect(() => tableName('KXvK')).toThrow('Not a side')
  })
})
