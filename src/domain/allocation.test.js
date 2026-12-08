import { describe, it, expect } from 'vitest'
import { isValidAllocation, targetCentsFor, validateAllocation } from './allocation.js'

describe('isValidAllocation', () => {
  it('accepts three whole-number shares that make 100', () => {
    expect(isValidAllocation({ needs: 50, wants: 30, savings: 20 })).toBe(true)
    expect(isValidAllocation({ needs: 100, wants: 0, savings: 0 })).toBe(true)
  })

  it('rejects shares that do not add to 100, or are not whole, or out of range', () => {
    expect(isValidAllocation({ needs: 50, wants: 30, savings: 10 })).toBe(false)
    expect(isValidAllocation({ needs: 50, wants: 30, savings: 25 })).toBe(false)
    expect(isValidAllocation({ needs: 33.3, wants: 33.3, savings: 33.4 })).toBe(false)
    expect(isValidAllocation({ needs: -10, wants: 60, savings: 50 })).toBe(false)
    expect(isValidAllocation({ needs: 50, wants: 50 })).toBe(false)
    expect(isValidAllocation(null)).toBe(false)
  })
})

describe('validateAllocation', () => {
  it('parses numeric strings and returns a clean split', () => {
    expect(validateAllocation({ needs: '50', wants: '30', savings: '20' })).toEqual({
      ok: true,
      value: { needs: 50, wants: 30, savings: 20 },
    })
  })

  it('explains why a draft is rejected', () => {
    expect(validateAllocation({ needs: '50', wants: '30', savings: '15' }).error).toMatch(/add up to 100/i)
    expect(validateAllocation({ needs: 'x', wants: '30', savings: '20' }).error).toMatch(/whole number/i)
  })
})

describe('targetCentsFor', () => {
  it('takes a whole-cent share of income', () => {
    expect(targetCentsFor(300000, 20)).toBe(60000)
    expect(targetCentsFor(123457, 30)).toBe(37037)
    expect(targetCentsFor(0, 50)).toBe(0)
  })
})
