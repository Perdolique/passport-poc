import { defineConfig } from 'drizzle-kit'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDirectory = dirname(
  fileURLToPath(import.meta.url)
)

if (typeof process.loadEnvFile === 'function') {
  const backendEnvPath = resolve(currentDirectory, '.env')
  const rootEnvPath = resolve(currentDirectory, '../.env')

  if (existsSync(backendEnvPath)) {
    process.loadEnvFile(backendEnvPath)
  }

  if (existsSync(rootEnvPath)) {
    process.loadEnvFile(rootEnvPath)
  }
}

if (process.env.DATABASE_URL === undefined) {
  throw new Error('DATABASE_URL is not defined in environment variables')
}

export default defineConfig({
  dialect: 'postgresql',
  out: './migrations',
  schema: './src/db/schema.ts',

  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
})
