import { describe, it, expect } from 'vitest'
import { createHttpDb, createWsDb } from '../client'

const TEST_CONNECTION_STRING = 'postgresql://user:pass@localhost:5432/passport_test'

describe(createHttpDb, () => {
  it('should create a database client with relations', () => {
    const db = createHttpDb(TEST_CONNECTION_STRING)

    expect(db).toBeDefined()
    expect(typeof db).toBe('object')
  })

  it('should return the same instance for the same connection string', () => {
    const db1 = createHttpDb(TEST_CONNECTION_STRING)
    const db2 = createHttpDb(TEST_CONNECTION_STRING)

    expect(db1).toBe(db2)
  })
})

describe(createWsDb, () => {
  it('should create a database client with relations', () => {
    const db = createWsDb(TEST_CONNECTION_STRING)

    expect(db).toBeDefined()
    expect(typeof db).toBe('object')
  })

  it('should return the same instance for the same connection string', () => {
    const db1 = createWsDb(TEST_CONNECTION_STRING)
    const db2 = createWsDb(TEST_CONNECTION_STRING)

    expect(db1).toBe(db2)
  })
})
