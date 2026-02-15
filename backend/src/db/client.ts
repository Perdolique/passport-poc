import { neon, Pool } from '@neondatabase/serverless'
import { drizzle as drizzleHttp } from 'drizzle-orm/neon-http'
import { drizzle as drizzleWs } from 'drizzle-orm/neon-serverless'
import * as schema from './schema'
import { relations } from './relations'

type HttpDatabase = ReturnType<typeof createHttpDatabase>
type WsDatabase = ReturnType<typeof createWsDatabase>

function createHttpDatabase(connectionString: string) {
  const sql = neon(connectionString)

  return drizzleHttp({
    client: sql,
    schema,
    relations,
  })
}

function createWsDatabase(pool: Pool) {
  return drizzleWs({
    client: pool,
    schema,
    relations,
  })
}

const httpDbCache = new Map<string, HttpDatabase>()
const wsDbCache = new Map<string, WsDatabase>()
const wsPoolCache = new Map<string, Pool>()

function createHttpDb(connectionString: string): HttpDatabase {
  const cachedDatabase = httpDbCache.get(connectionString)

  if (cachedDatabase !== undefined) {
    return cachedDatabase
  }

  const database = createHttpDatabase(connectionString)

  httpDbCache.set(connectionString, database)

  return database
}

function createWsDb(connectionString: string): WsDatabase {
  const cachedDatabase = wsDbCache.get(connectionString)

  if (cachedDatabase !== undefined) {
    return cachedDatabase
  }

  let pool = wsPoolCache.get(connectionString)

  if (pool === undefined) {
    pool = new Pool({
      connectionString,
    })

    wsPoolCache.set(connectionString, pool)
  }

  const database = createWsDatabase(pool)

  wsDbCache.set(connectionString, database)

  return database
}

type Database = HttpDatabase
type TransactionDatabase = Parameters<Parameters<WsDatabase['transaction']>[0]>[0]

export {
  type HttpDatabase,
  type WsDatabase,
  type TransactionDatabase,
  type Database,
  createHttpDb,
  createWsDb,
}
