PRAGMA foreign_keys=OFF;

CREATE TABLE `__new_auth_providers` (
  `id` text PRIMARY KEY,
  `name` text NOT NULL,
  `type` text NOT NULL,
  `is_active` integer DEFAULT true NOT NULL,
  `config` text,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL,
  CONSTRAINT `auth_providers_id_check` CHECK(`id` in ('anonymous', 'twitch')),
  CONSTRAINT `auth_providers_type_check` CHECK(`type` in ('anonymous', 'oauth'))
);
--> statement-breakpoint
INSERT INTO `__new_auth_providers`(`id`, `name`, `type`, `is_active`, `config`, `created_at`, `updated_at`)
SELECT `id`, `name`, `type`, `is_active`, `config`, `created_at`, `updated_at` FROM `auth_providers`;
--> statement-breakpoint
DROP TABLE `auth_providers`;
--> statement-breakpoint
ALTER TABLE `__new_auth_providers` RENAME TO `auth_providers`;
--> statement-breakpoint

CREATE TABLE `__new_users` (
  `id` text PRIMARY KEY,
  `nickname` text NOT NULL,
  `role` text DEFAULT 'user' NOT NULL,
  `created_at` integer NOT NULL,
  CONSTRAINT `users_role_check` CHECK(`role` in ('user', 'admin'))
);
--> statement-breakpoint
INSERT INTO `__new_users`(`id`, `nickname`, `role`, `created_at`)
SELECT `id`, `nickname`, `role`, `created_at` FROM `users`;
--> statement-breakpoint
DROP TABLE `users`;
--> statement-breakpoint
ALTER TABLE `__new_users` RENAME TO `users`;
--> statement-breakpoint

CREATE TABLE `__new_oauth_accounts` (
  `id` text PRIMARY KEY,
  `provider_id` text NOT NULL,
  `provider_user_id` text NOT NULL,
  `user_id` text NOT NULL,
  `provider_login` text,
  `provider_display_name` text,
  `provider_profile_image_url` text,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL,
  CONSTRAINT `fk_oauth_accounts_provider_id_auth_providers_id_fk` FOREIGN KEY (`provider_id`) REFERENCES `auth_providers`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_oauth_accounts_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
INSERT INTO `__new_oauth_accounts`(
  `id`,
  `provider_id`,
  `provider_user_id`,
  `user_id`,
  `provider_login`,
  `provider_display_name`,
  `provider_profile_image_url`,
  `created_at`,
  `updated_at`
)
SELECT
  `id`,
  `provider_id`,
  `provider_user_id`,
  `user_id`,
  NULL,
  NULL,
  NULL,
  `created_at`,
  `updated_at`
FROM `oauth_accounts`;
--> statement-breakpoint
DROP TABLE `oauth_accounts`;
--> statement-breakpoint
ALTER TABLE `__new_oauth_accounts` RENAME TO `oauth_accounts`;
--> statement-breakpoint

CREATE TABLE `__new_refresh_tokens` (
  `id` text PRIMARY KEY,
  `token_hash` text NOT NULL UNIQUE,
  `client_id` text NOT NULL,
  `user_id` text NOT NULL,
  `family_id` text NOT NULL,
  `rotated_from_id` text REFERENCES `refresh_tokens`(`id`) ON DELETE SET NULL,
  `revoked_at` integer,
  `scope` text,
  `expires_at` integer NOT NULL,
  `created_at` integer NOT NULL,
  CONSTRAINT `fk_refresh_tokens_client_id_oauth_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `oauth_clients`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_refresh_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
INSERT INTO `__new_refresh_tokens`(
  `id`,
  `token_hash`,
  `client_id`,
  `user_id`,
  `family_id`,
  `rotated_from_id`,
  `revoked_at`,
  `scope`,
  `expires_at`,
  `created_at`
)
SELECT
  `id`,
  `token_hash`,
  `client_id`,
  `user_id`,
  `id`,
  NULL,
  NULL,
  `scope`,
  `expires_at`,
  `created_at`
FROM `refresh_tokens`;
--> statement-breakpoint
DROP TABLE `refresh_tokens`;
--> statement-breakpoint
ALTER TABLE `__new_refresh_tokens` RENAME TO `refresh_tokens`;
--> statement-breakpoint

PRAGMA foreign_keys=ON;

CREATE UNIQUE INDEX `users_nickname_idx` ON `users` (`nickname`);
--> statement-breakpoint
CREATE INDEX `users_created_at_idx` ON `users` (`created_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `oauth_accounts_provider_user_idx` ON `oauth_accounts` (`provider_id`, `provider_user_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `oauth_accounts_user_provider_idx` ON `oauth_accounts` (`user_id`, `provider_id`);
--> statement-breakpoint
CREATE INDEX `oauth_accounts_user_id_idx` ON `oauth_accounts` (`user_id`);
--> statement-breakpoint
CREATE INDEX `refresh_tokens_family_id_idx` ON `refresh_tokens` (`family_id`);
--> statement-breakpoint
CREATE INDEX `refresh_tokens_expires_at_idx` ON `refresh_tokens` (`expires_at`);
