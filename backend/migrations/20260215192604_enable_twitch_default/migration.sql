UPDATE auth_providers
SET
  is_active = true,
  config = jsonb_build_object(
    'provider', 'twitch',
    'authorizationUrl', 'https://id.twitch.tv/oauth2/authorize',
    'tokenUrl', 'https://id.twitch.tv/oauth2/token',
    'userInfoUrl', 'https://api.twitch.tv/helix/users'
  ),
  updated_at = now()
WHERE id = 'twitch';
