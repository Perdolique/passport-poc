function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function getEnvString(rawEnv: unknown, key: 'CORS_ALLOWED_ORIGINS' | 'FRONTEND_URL'): string | undefined {
  if (!isRecord(rawEnv)) {
    return undefined
  }

  const value = rawEnv[key]

  if (typeof value !== 'string' || value === '') {
    return undefined
  }

  return value
}

function toOrigin(rawValue: string): string | null {
  let parsedUrl: URL | undefined = undefined

  try {
    parsedUrl = new URL(rawValue)
  } catch {
    return null
  }

  const isHttpOrigin = parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:'

  if (!isHttpOrigin) {
    return null
  }

  return parsedUrl.origin
}

function parseOriginList(rawValue: string | undefined): string[] {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return []
  }

  const values = rawValue.split(',').map((value) => value.trim()).filter((value) => value !== '')
  const originSet = new Set<string>()

  for (const value of values) {
    const origin = toOrigin(value)

    if (origin !== null) {
      originSet.add(origin)
    }
  }

  return [...originSet]
}

function getAllowedOrigins(rawEnv: unknown): string[] {
  const frontendUrl = getEnvString(rawEnv, 'FRONTEND_URL')
  const corsOrigins = getEnvString(rawEnv, 'CORS_ALLOWED_ORIGINS')
  const frontendOrigin = frontendUrl === undefined ? null : toOrigin(frontendUrl)
  const configuredOrigins = parseOriginList(corsOrigins)
  const originSet = new Set(configuredOrigins)

  if (frontendOrigin !== null) {
    originSet.add(frontendOrigin)
  }

  return [...originSet]
}

function isOriginAllowed(allowedOrigins: string[], origin: string): boolean {
  return allowedOrigins.includes(origin)
}

export {
  getAllowedOrigins,
  isOriginAllowed,
}
