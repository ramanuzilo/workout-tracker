import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DRAFT_KEY_PREFIX, clearDraftsForUser } from './draft-storage'

beforeEach(() => {
  localStorage.clear()
})

describe('clearDraftsForUser — §8.3/§8.6', () => {
  it('menghapus semua draft milik user yang logout', () => {
    localStorage.setItem(`${DRAFT_KEY_PREFIX}user-a:new`, '{"nama":"Push Day"}')
    localStorage.setItem(`${DRAFT_KEY_PREFIX}user-a:sesi-1`, '{"nama":"Leg Day"}')

    clearDraftsForUser('user-a')

    expect(localStorage.length).toBe(0)
  })

  it('mempertahankan draft user lain (perangkat bersama tidak kehilangan data user lain)', () => {
    localStorage.setItem(`${DRAFT_KEY_PREFIX}user-a:new`, 'a')
    localStorage.setItem(`${DRAFT_KEY_PREFIX}user-b:new`, 'b')

    clearDraftsForUser('user-a')

    expect(localStorage.getItem(`${DRAFT_KEY_PREFIX}user-a:new`)).toBeNull()
    expect(localStorage.getItem(`${DRAFT_KEY_PREFIX}user-b:new`)).toBe('b')
  })

  it('mempertahankan key non-draft', () => {
    localStorage.setItem(`${DRAFT_KEY_PREFIX}user-a:new`, 'a')
    localStorage.setItem('evoltra-theme', 'dark')

    clearDraftsForUser('user-a')

    expect(localStorage.getItem('evoltra-theme')).toBe('dark')
  })

  it('userId kosong → tidak menghapus apa pun', () => {
    localStorage.setItem(`${DRAFT_KEY_PREFIX}user-a:new`, 'a')

    clearDraftsForUser('')

    expect(localStorage.getItem(`${DRAFT_KEY_PREFIX}user-a:new`)).toBe('a')
  })

  it('localStorage diblokir → tidak melempar (logout tidak boleh gagal)', () => {
    const spy = vi.spyOn(Storage.prototype, 'length', 'get').mockImplementation(() => {
      throw new Error('storage diblokir')
    })

    expect(() => clearDraftsForUser('user-a')).not.toThrow()

    spy.mockRestore()
  })

  it('localStorage.removeItem melempar → ditangkap, tidak menggagalkan logout', () => {
    localStorage.setItem(`${DRAFT_KEY_PREFIX}user-a:new`, 'a')
    const spy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('diblokir')
    })

    expect(() => clearDraftsForUser('user-a')).not.toThrow()

    spy.mockRestore()
  })
})
