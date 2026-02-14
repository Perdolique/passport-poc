/**
 * Generate a cryptographically secure random string
 */
function generateRandomString(length: number): string {
  const array = new Uint8Array(length)

  crypto.getRandomValues(array)

  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Generate a random UUID v4
 */
function generateId(): string {
  return crypto.randomUUID()
}

/**
 * Hash a string using SHA-256
 */
async function hashString(input: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(input)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = new Uint8Array(hashBuffer)
  const result: string[] = []

  for (const item of hashArray) {
    const hex = item.toString(16).padStart(2, '0')

    result.push(hex)
  }

  return result.join('')
}

/**
 * Generate a PKCE code verifier (43-128 characters)
 */
function generateCodeVerifier(): string {
  const array = new Uint8Array(32)

  crypto.getRandomValues(array)

  return base64UrlEncode(array)
}

/**
 * Generate a PKCE code challenge from a verifier using S256 method
 */
async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(verifier)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)

  return base64UrlEncode(
    new Uint8Array(hashBuffer),
  )
}

/**
 * Base64 URL-safe encoding (no padding)
 */
function base64UrlEncode(buffer: Uint8Array): string {
  const base64 = btoa(
    String.fromCodePoint(...buffer),
  )

  return base64
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

/**
 * Constant-time string comparison to prevent timing attacks
 * Uses a manual implementation since crypto.subtle.timingSafeEqual is not universally available
 */
function timingSafeEqual(str1: string, str2: string): boolean {
  const encoder = new TextEncoder()
  const aBuffer = encoder.encode(str1)
  const bBuffer = encoder.encode(str2)
  const maxLength = Math.max(aBuffer.length, bBuffer.length)

  // Constant-time comparison with arithmetic to avoid early exits
  let result = Math.abs(aBuffer.length - bBuffer.length)
  
  for (let index = 0; index < maxLength; index += 1) {
    const aByte = index < aBuffer.length ? aBuffer[index] : 0
    const bByte = index < bBuffer.length ? bBuffer[index] : 0

    result += Math.abs(aByte - bByte)
  }

  return result === 0
}

/**
 * Verify plaintext input against a stored SHA-256 hash
 */
async function verifyHash(input: string, expectedHash: string): Promise<boolean> {
  const inputHash = await hashString(input)

  return timingSafeEqual(inputHash, expectedHash)
}

/**
 * Verify PKCE code challenge against code verifier
 *
 */
async function verifyCodeChallenge(
  verifier: string,
  challenge: string,
  method: string,
): Promise<boolean> {
  if (method === 'S256') {
    const expectedChallenge = await generateCodeChallenge(verifier)

    return timingSafeEqual(expectedChallenge, challenge)
  }

  return false
}

/**
 * Create an expiration date from now
 */
function createExpirationDate(days: number): Date {
  const date = new Date()

  date.setDate(date.getDate() + days)

  return date
}

export {
  generateRandomString,
  generateId,
  hashString,
  verifyHash,
  generateCodeVerifier,
  generateCodeChallenge,
  verifyCodeChallenge,
  createExpirationDate,
}
