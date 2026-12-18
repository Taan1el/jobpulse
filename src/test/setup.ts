import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, vi } from 'vitest'
import { resetStoreForTests, settleStore } from '../local/store'

// Reading IndexedDB takes a moment when several test files run at once.
configure({ asyncUtilTimeout: 4000 })

// Every test starts with an empty IndexedDB, an empty localStorage and a store
// that has not read either yet.
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  resetStoreForTests()
  if (typeof window !== 'undefined') {
    window.localStorage.clear()
  }
})

// Late work from one test must not write into the store of the next.
afterEach(async () => {
  await settleStore()
})
