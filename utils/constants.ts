export const DEFAULT_ZALO_API_BASE_URL = 'https://openapi.zalo.me';
export const DEFAULT_ZALO_OAUTH_BASE_URL = 'https://oauth.zaloapp.com';
export const DEFAULT_TOKEN_DATABASE_PATH = 'zalo-oauth-tokens.sqlite';
export const ACCESS_TOKEN_SAFETY_MARGIN_SECONDS = 5 * 60;
export const OA_ACCESS_TOKEN_TTL_SECONDS = 25 * 60 * 60;
export const OA_REFRESH_TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60;

export const TOKEN_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS zalo_oauth_tokens (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	account_id TEXT NOT NULL UNIQUE,
	oa_id TEXT,
	app_id TEXT NOT NULL,
	app_secret TEXT NOT NULL,
	access_token TEXT NOT NULL,
	refresh_token TEXT NOT NULL,
	access_token_expires_at TEXT,
	refresh_token_expires_at TEXT,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_zalo_tokens_account_id
ON zalo_oauth_tokens(account_id);

CREATE INDEX IF NOT EXISTS idx_zalo_tokens_oa_id
ON zalo_oauth_tokens(oa_id);

CREATE INDEX IF NOT EXISTS idx_zalo_tokens_access_expiry
ON zalo_oauth_tokens(access_token_expires_at);
`;
