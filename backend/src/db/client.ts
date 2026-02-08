import { drizzle } from 'drizzle-orm/d1'
import * as schema from './schema'
import { relations } from './relations'

type Database = ReturnType<typeof createDb>

function createDb(d1: D1Database) {
  return drizzle(d1, {
    schema,
    relations,
  })
}

export {
  type Database,
  createDb,
}
