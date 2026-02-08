ALTER TABLE `users` ADD `nickname` text;--> statement-breakpoint
UPDATE `users`
SET `nickname` = 'legacy-' || lower(replace(`id`, '-', ''))
WHERE `nickname` IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `users_nickname_idx` ON `users` (`nickname`);--> statement-breakpoint
CREATE INDEX `users_created_at_idx` ON `users` (`created_at`);
