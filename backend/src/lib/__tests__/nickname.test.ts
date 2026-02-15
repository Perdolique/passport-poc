import { describe, it, expect, vi } from 'vitest'
import {
  NicknameGenerationError,
  generateNicknameCandidate,
  insertUserWithGeneratedNickname,
} from '../nickname'

function createMockDb(valuesSpy: ReturnType<typeof vi.fn>) {
  return {
    insert: vi.fn().mockReturnValue({
      values: valuesSpy,
    }),
  }
}

describe('nickname candidate generation', () => {
  it('should generate readable nickname in expected format', () => {
    const nickname = generateNicknameCandidate()

    expect(nickname).toMatch(/^[a-z]+-[a-z]+-[a-z0-9]{5}$/)
  })
})

describe('nickname insertion with retries', () => {
  it('should retry when nickname collision happens', async () => {
    const valuesSpy = vi.fn()
      .mockReturnValueOnce({
        returning: vi.fn().mockRejectedValue(new Error('UNIQUE constraint failed: users.nickname')),
      })
      .mockReturnValueOnce({
        returning: vi.fn().mockResolvedValue([{
          id: 'user-1',
          nickname: 'swift-otter-a1b2c',
        }]),
      })
    const db = createMockDb(valuesSpy)

    const createdUser = await insertUserWithGeneratedNickname(db as never)

    expect(createdUser.nickname).toMatch(/^[a-z]+-[a-z]+-[a-z0-9]{5}$/)
    expect(createdUser.id).toBe('user-1')
    expect(valuesSpy).toHaveBeenCalledTimes(2)
  })

  it('should throw NicknameGenerationError after max attempts', async () => {
    const valuesSpy = vi.fn().mockReturnValue({
      returning: vi.fn().mockRejectedValue(new Error('UNIQUE constraint failed: users.nickname')),
    })
    const db = createMockDb(valuesSpy)

    await expect(insertUserWithGeneratedNickname(db as never))
      .rejects
      .toBeInstanceOf(NicknameGenerationError)
    expect(valuesSpy).toHaveBeenCalledTimes(10)
  })
})
