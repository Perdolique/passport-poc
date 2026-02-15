import { describe, it, expect, vi, beforeEach } from 'vitest'
import { handleOAuthLogin, handleOAuthLink } from '../oauth-flows'
import { AccountLinkError } from '../account-link-error'
import type { Database } from '../../db/client'
import { generateId } from '../crypto'

vi.mock('../crypto', async () => {
  const actual = await vi.importActual('../crypto')
  return {
    ...actual,
    generateId: vi.fn(),
  }
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function findOauthInsertPayload(calls: unknown[][]): Record<string, unknown> | undefined {
  for (const call of calls) {
    const [firstArgument] = call
    const hasRecordArgument = isRecord(firstArgument)

    if (hasRecordArgument && firstArgument.providerId === 'twitch') {
      return firstArgument
    }
  }

  return undefined
}

describe('oauth-flows', () => {
  let mockDb: Database = undefined as unknown as Database
  let mockInsert: ReturnType<typeof vi.fn> = vi.fn()
  let mockInsertValues: ReturnType<typeof vi.fn> = vi.fn()
  let mockTransaction: ReturnType<typeof vi.fn> = vi.fn()
  let mockUpdate: ReturnType<typeof vi.fn> = vi.fn()
  let mockFindFirst: ReturnType<typeof vi.fn> = vi.fn()

  beforeEach(() => {
    mockInsertValues = vi.fn().mockResolvedValue(undefined)
    mockInsert = vi.fn().mockReturnValue({
      values: mockInsertValues,
    })
    mockUpdate = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    })
    interface MockTransactionContext {
      insert: typeof mockInsert;
    }

    mockTransaction = vi.fn().mockImplementation((runInTransaction: (tx: MockTransactionContext) => unknown) =>
      runInTransaction({
        insert: mockInsert,
      }),
    )
    mockFindFirst = vi.fn()

    mockDb = {
      insert: mockInsert,
      transaction: mockTransaction,
      update: mockUpdate,
      query: {
        oauthAccounts: {
          findFirst: mockFindFirst,
        },
      },
    } as unknown as Database

    vi.clearAllMocks()
  })

  const mockAccountData = {
    providerDisplayName: 'Twitch User',
    providerId: 'twitch' as const,
    providerLogin: 'twitch-user',
    providerProfileImageUrl: 'https://example.com/avatar.png',
    providerUserId: 'twitch-123',
  }

  describe(handleOAuthLogin, () => {
    it('should update tokens and return existing user ID if account exists', async () => {
      const existingAccount = {
        id: 'oauth-acc-123',
        userId: 'user-existing',
        providerId: 'twitch',
        providerUserId: 'twitch-123',
      }

      mockFindFirst.mockResolvedValue(existingAccount)

      const result = await handleOAuthLogin(mockDb, mockAccountData)

      expect(result).toBe('user-existing')
      expect(mockUpdate).toHaveBeenCalled()
      expect(mockInsert).not.toHaveBeenCalled()
    })

    it('should create new user and account if account does not exist', async () => {
      mockFindFirst.mockResolvedValue(null)
      vi.mocked(generateId).mockReturnValueOnce('user-new').mockReturnValueOnce('oauth-acc-new')

      const result = await handleOAuthLogin(mockDb, mockAccountData)
      const insertCalls: unknown[][] = mockInsertValues.mock.calls
      const oauthInsertPayload = findOauthInsertPayload(insertCalls)

      if (oauthInsertPayload === undefined) {
        throw new Error('Expected OAuth account insert payload')
      }

      expect(result).toBe('user-new')
      // users + oauthAccounts
      expect(mockInsert).toHaveBeenCalledTimes(2)
      expect(oauthInsertPayload).toHaveProperty('providerLogin', 'twitch-user')
      expect(oauthInsertPayload).toHaveProperty('providerDisplayName', 'Twitch User')
      expect(oauthInsertPayload).toHaveProperty('providerProfileImageUrl', 'https://example.com/avatar.png')
      expect(oauthInsertPayload).not.toHaveProperty('accessToken')
      expect(oauthInsertPayload).not.toHaveProperty('refreshToken')
      expect(oauthInsertPayload).not.toHaveProperty('tokenExpiresAt')
    })
  })

  describe(handleOAuthLink, () => {
    it('should update tokens if account already linked to same user', async () => {
      const userId = 'user-123'
      const existingAccount = {
        id: 'oauth-acc-123',
        userId: 'user-123',
        providerId: 'twitch',
        providerUserId: 'twitch-123',
      }

      mockFindFirst.mockResolvedValue(existingAccount)

      await handleOAuthLink(mockDb, userId, mockAccountData)

      expect(mockUpdate).toHaveBeenCalled()
      expect(mockInsert).not.toHaveBeenCalled()
    })

    it('should throw error if account linked to different user', async () => {
      const userId = 'user-123'
      const existingAccount = {
        id: 'oauth-acc-123',
        userId: 'user-different',
        providerId: 'twitch',
        providerUserId: 'twitch-123',
      }

      mockFindFirst.mockResolvedValue(existingAccount)

      await expect(handleOAuthLink(mockDb, userId, mockAccountData)).rejects.toThrow(
        'This account is already linked to another user',
      )
    })

    it('should create new link if account not linked', async () => {
      const userId = 'user-123'
      mockFindFirst.mockResolvedValue(null)
      vi.mocked(generateId).mockReturnValue('oauth-acc-new')

      await handleOAuthLink(mockDb, userId, mockAccountData)
      const insertCalls: unknown[][] = mockInsertValues.mock.calls
      const oauthInsertPayload = findOauthInsertPayload(insertCalls)

      if (oauthInsertPayload === undefined) {
        throw new Error('Expected OAuth account insert payload')
      }

      // oauthAccounts - should create new OAuth account link
      expect(mockInsert).toHaveBeenCalled()
      // No longer updates users table - anonymous status is computed from oauth_accounts
      expect(mockUpdate).not.toHaveBeenCalled()
      expect(oauthInsertPayload).toHaveProperty('providerLogin', 'twitch-user')
      expect(oauthInsertPayload).toHaveProperty('providerDisplayName', 'Twitch User')
      expect(oauthInsertPayload).toHaveProperty('providerProfileImageUrl', 'https://example.com/avatar.png')
      expect(oauthInsertPayload).not.toHaveProperty('accessToken')
      expect(oauthInsertPayload).not.toHaveProperty('refreshToken')
      expect(oauthInsertPayload).not.toHaveProperty('tokenExpiresAt')
    })

    it('should have error code ACCOUNT_ALREADY_LINKED when account linked to different user', async () => {
      const userId = 'user-123'
      const existingAccount = {
        id: 'oauth-acc-123',
        userId: 'user-different',
        providerId: 'twitch',
        providerUserId: 'twitch-123',
      }

      mockFindFirst.mockResolvedValue(existingAccount)

      try {
        await handleOAuthLink(mockDb, userId, mockAccountData)
        expect.fail('Should have thrown an error')
      } catch (error: unknown) {
        expect(error).toBeInstanceOf(AccountLinkError)
        expect((error as AccountLinkError).code).toBe('ACCOUNT_ALREADY_LINKED')
      }
    })
  })
})
