import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DRAFT_KEY_PREFIX,
  clearDraftsForUser,
  draftKey,
  hapusDraft,
  hapusDraftUserLain,
  muatDraft,
  simpanDraft,
} from './draft-storage'
import type { SessionDraft } from '@/types/domain'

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

const DRAFT: SessionDraft = {
  name: 'Push Day',
  workoutDate: '2026-12-15',
  notes: 'catatan',
  exercises: [],
}

describe('draftKey — format §8.6', () => {
  it('create → `workout-draft:v1:{userId}:new`, edit → `:{sessionId}`', () => {
    expect(draftKey('u-1', 'new')).toBe(`${DRAFT_KEY_PREFIX}u-1:new`)
    expect(draftKey('u-1', 's-9')).toBe(`${DRAFT_KEY_PREFIX}u-1:s-9`)
  })
})

describe('simpanDraft / muatDraft / hapusDraft — §8.6', () => {
  it('round-trip: simpan lalu muat mengembalikan draft sama', () => {
    simpanDraft('u-1', 'new', DRAFT)
    expect(muatDraft('u-1', 'new')).toEqual(DRAFT)
    // Draft lain (sesi/user berbeda) tidak ikut terbaca.
    expect(muatDraft('u-2', 'new')).toBeNull()
    expect(muatDraft('u-1', 's-1')).toBeNull()
  })

  it('tidak ada draft → null', () => {
    expect(muatDraft('u-1', 'new')).toBeNull()
  })

  it('JSON rusak → null + key dihapus (error parsing, §8.6)', () => {
    localStorage.setItem(draftKey('u-1', 'new'), '{rusak')

    expect(muatDraft('u-1', 'new')).toBeNull()
    expect(localStorage.getItem(draftKey('u-1', 'new'))).toBeNull()
  })

  it('JSON valid tetapi bukan SessionDraft → null + key dihapus', () => {
    localStorage.setItem(draftKey('u-1', 'new'), '{"name":123}')
    expect(muatDraft('u-1', 'new')).toBeNull()
    expect(localStorage.getItem(draftKey('u-1', 'new'))).toBeNull()

    localStorage.setItem(draftKey('u-1', 'new'), '"bukan object"')
    expect(muatDraft('u-1', 'new')).toBeNull()
    expect(localStorage.getItem(draftKey('u-1', 'new'))).toBeNull()
  })

  it('hapusDraft hanya menghapus key sesi itu', () => {
    simpanDraft('u-1', 'new', DRAFT)
    simpanDraft('u-1', 's-1', DRAFT)

    hapusDraft('u-1', 'new')

    expect(localStorage.getItem(draftKey('u-1', 'new'))).toBeNull()
    expect(localStorage.getItem(draftKey('u-1', 's-1'))).not.toBeNull()
  })

  it('userId kosong → tidak menulis, tidak membaca, tidak menghapus', () => {
    simpanDraft('', 'new', DRAFT)
    expect(localStorage.length).toBe(0)

    localStorage.setItem(draftKey('u-1', 'new'), 'x')
    hapusDraft('', 'new')
    expect(localStorage.getItem(draftKey('u-1', 'new'))).toBe('x')
  })

  it('localStorage diblokir → tanpa throw (editor tetap jalan, §8.6)', () => {
    const spySet = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('diblokir')
    })
    expect(() => simpanDraft('u-1', 'new', DRAFT)).not.toThrow()
    spySet.mockRestore()

    const spyGet = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('diblokir')
    })
    expect(muatDraft('u-1', 'new')).toBeNull()
    spyGet.mockRestore()
  })
})

describe('hapusDraftUserLain — §8.6: draft user lain diabaikan & dihapus', () => {
  it('menghapus draft user lain; mempertahankan milik user aktif & key non-draft', () => {
    localStorage.setItem(draftKey('user-a', 'new'), 'a')
    localStorage.setItem(draftKey('user-a', 's-1'), 'a2')
    localStorage.setItem(draftKey('user-b', 'new'), 'b')
    localStorage.setItem('evoltra-theme', 'dark')

    hapusDraftUserLain('user-b')

    expect(localStorage.getItem(draftKey('user-b', 'new'))).toBe('b')
    expect(localStorage.getItem(draftKey('user-a', 'new'))).toBeNull()
    expect(localStorage.getItem(draftKey('user-a', 's-1'))).toBeNull()
    expect(localStorage.getItem('evoltra-theme')).toBe('dark')
  })

  it('storage diblokir → tidak melempar', () => {
    const spy = vi.spyOn(Storage.prototype, 'length', 'get').mockImplementation(() => {
      throw new Error('diblokir')
    })
    expect(() => hapusDraftUserLain('user-b')).not.toThrow()
    spy.mockRestore()
  })
})
