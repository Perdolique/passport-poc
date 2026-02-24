INSERT INTO auth_providers (id, name, type, is_active, config, created_at, updated_at)
VALUES (
  'anonymous',
  'Anonymous',
  'anonymous',
  true,
  '{"provider":"anonymous"}'::jsonb,
  now(),
  now()
)
ON CONFLICT (id) DO NOTHING;

--> statement-breakpoint
INSERT INTO auth_providers (id, name, type, is_active, config, created_at, updated_at)
VALUES (
  'twitch',
  'Twitch',
  'oauth',
  true,
  '{"provider":"twitch","authorizationUrl":"https://id.twitch.tv/oauth2/authorize","tokenUrl":"https://id.twitch.tv/oauth2/token","userInfoUrl":"https://api.twitch.tv/helix/users"}'::jsonb,
  now(),
  now()
)
ON CONFLICT (id) DO NOTHING;
