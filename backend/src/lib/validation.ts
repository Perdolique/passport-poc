import * as v from 'valibot'
import type { AuthProviderId } from '../types'

/**
 * Schema for validating auth provider ID route parameter
 */
const AuthProviderIdParamSchema = v.picklist(['twitch', 'anonymous'] satisfies AuthProviderId[])

/**
 * Schema for validating admin provider update request body
 */
const UpdateProviderBodySchema = v.object({
  isActive: v.boolean(),
})

/**
 * Type for validated update provider request body
 */
const OAuthClientIdSchema = v.pipe(
  v.string(),
  v.minLength(3),
  v.maxLength(64),
  v.regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
)

const OAuthClientIdParamSchema = OAuthClientIdSchema

const OAuthClientNameSchema = v.pipe(
  v.string(),
  v.minLength(1),
  v.maxLength(120),
)

const UserIdParamSchema = v.pipe(
  v.string(),
  v.minLength(1),
  v.maxLength(128),
  v.regex(/^[a-zA-Z0-9-]+$/),
)

const AdminUsersSearchQuerySchema = v.pipe(
  v.string(),
  v.minLength(1),
  v.maxLength(64),
  v.regex(/^[a-zA-Z0-9-]+$/),
)

/**
 * Schema for validating admin OAuth client creation request body
 */
const CreateOAuthClientBodySchema = v.object({
  id: OAuthClientIdSchema,
  name: OAuthClientNameSchema,
  redirectUris: v.pipe(v.array(v.string()), v.minLength(1)),
})

type UpdateProviderBody = v.InferOutput<typeof UpdateProviderBodySchema>
type CreateOAuthClientBody = v.InferOutput<typeof CreateOAuthClientBodySchema>
type AdminUsersSearchQuery = v.InferOutput<typeof AdminUsersSearchQuerySchema>

export {
  AuthProviderIdParamSchema,
  UpdateProviderBodySchema,
  OAuthClientIdParamSchema,
  CreateOAuthClientBodySchema,
  UserIdParamSchema,
  AdminUsersSearchQuerySchema,
}

export type {
  UpdateProviderBody,
  CreateOAuthClientBody,
  AdminUsersSearchQuery,
}
