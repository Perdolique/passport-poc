import { users } from '../db/schema'
import { customAlphabet } from 'nanoid'

const MAX_NICKNAME_GENERATION_ATTEMPTS = 10
const NICKNAME_SUFFIX_NUMBERS = '0123456789'
const NICKNAME_SUFFIX_LOWERCASE = 'abcdefghijklmnopqrstuvwxyz'
const NICKNAME_SUFFIX_ALPHABET = NICKNAME_SUFFIX_NUMBERS + NICKNAME_SUFFIX_LOWERCASE
const NICKNAME_SUFFIX_LENGTH = 5
const generateNicknameSuffix = customAlphabet(NICKNAME_SUFFIX_ALPHABET, NICKNAME_SUFFIX_LENGTH)
interface CreatedUser {
  id: string;
  nickname: string;
}

interface NicknameInsertDb {
  insert: (table: typeof users) => {
    values: (values: { nickname: string }) => {
      returning: (_selection: {
        id: typeof users.id;
        nickname: typeof users.nickname;
      }) => Promise<CreatedUser[]>;
    };
  };
}

const ADJECTIVES = [
  'brisk',
  'calm',
  'clever',
  'crisp',
  'fierce',
  'gentle',
  'mellow',
  'nimble',
  'rapid',
  'steady',
  'swift',
  'vivid',
]

const NOUNS = [
  'badger',
  'falcon',
  'fox',
  'lynx',
  'otter',
  'panda',
  'raven',
  'salmon',
  'sparrow',
  'tiger',
  'wolf',
  'yak',
]

class NicknameGenerationError extends Error {
  constructor() {
    super('Failed to generate unique nickname')
    this.name = 'NicknameGenerationError'
  }
}

function getRandomIndex(maxExclusive: number): number {
  if (maxExclusive < 1) {
    throw new Error('Random index upper bound must be greater than zero')
  }

  const values = new Uint32Array(1)
  crypto.getRandomValues(values)

  return (values[0] ?? 0) % maxExclusive
}

function generateNicknameCandidate(): string {
  const adjective = ADJECTIVES[getRandomIndex(ADJECTIVES.length)]
  const noun = NOUNS[getRandomIndex(NOUNS.length)]
  const suffix = generateNicknameSuffix()

  return `${adjective}-${noun}-${suffix}`
}

function collectErrorMessages(error: unknown): string[] {
  if (!(error instanceof Error)) {
    return []
  }

  const messages = [error.message]
  let currentCause = error.cause

  while (currentCause instanceof Error) {
    messages.push(currentCause.message)
    currentCause = currentCause.cause
  }

  return messages
}

function isNicknameUniqueConstraintError(error: unknown): boolean {
  const messages = collectErrorMessages(error)

  return messages.some((message) =>
    message.includes('UNIQUE constraint failed: users.nickname') ||
    message.includes('duplicate key value violates unique constraint') ||
    message.includes('users_nickname_idx')
  )
}

async function insertUserWithGeneratedNickname(db: NicknameInsertDb): Promise<CreatedUser> {
  for (let attempt = 0; attempt < MAX_NICKNAME_GENERATION_ATTEMPTS; attempt += 1) {
    const nickname = generateNicknameCandidate()

    try {
      // oxlint-disable-next-line no-await-in-loop
      const insertedUsers = await db.insert(users).values({
        nickname,
      }).returning({
        id: users.id,
        nickname: users.nickname,
      })
      const [createdUser] = insertedUsers

      if (createdUser === undefined) {
        throw new Error('Failed to insert user')
      }

      return createdUser
    } catch (error) {
      if (!isNicknameUniqueConstraintError(error)) {
        throw error
      }
    }
  }

  throw new NicknameGenerationError()
}

export {
  NicknameGenerationError,
  insertUserWithGeneratedNickname,
  generateNicknameCandidate,
}
