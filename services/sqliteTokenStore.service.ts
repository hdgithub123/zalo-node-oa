import path from 'path';
import sqlite3 from 'sqlite3';
import type { ICredentialDataDecryptedObject } from 'n8n-workflow';
import { DEFAULT_TOKEN_DATABASE_PATH, TOKEN_TABLE_SQL } from '../utils/constants';
import { ZaloNodeError } from '../utils/errors';

export interface TokenRow {
	account_id: string;
	oa_id: string | null;
	app_id: string;
	app_secret: string;
	access_token: string;
	refresh_token: string;
	access_token_expires_at: Date | null;
	refresh_token_expires_at: Date | null;
}

export interface TokenSummary {
	account_id: string;
	oa_id: string | null;
	app_id: string;
	access_token_expires_at: Date | null;
	refresh_token_expires_at: Date | null;
	updated_at: string | null;
}

export interface SaveTokenInput {
	accountId: string;
	oaId?: string;
	appId: string;
	appSecret: string;
	accessToken: string;
	refreshToken: string;
	accessTokenExpiresAt: Date;
	refreshTokenExpiresAt: Date;
}

interface RawTokenRow {
	account_id: string;
	oa_id: string | null;
	app_id: string;
	app_secret: string;
	access_token: string;
	refresh_token: string;
	access_token_expires_at: string | null;
	refresh_token_expires_at: string | null;
}

interface RawTokenSummary {
	account_id: string;
	oa_id: string | null;
	app_id: string;
	access_token_expires_at: string | null;
	refresh_token_expires_at: string | null;
	updated_at: string | null;
}

export function resolveTokenDatabasePath(value?: string): string {
	const configuredPath = value?.trim() || process.env.ZALO_TOKEN_DATABASE_PATH || DEFAULT_TOKEN_DATABASE_PATH;
	return path.isAbsolute(configuredPath) ? configuredPath : path.resolve(process.cwd(), configuredPath);
}

export function getTokenStorePathFromCredentials(credentials: ICredentialDataDecryptedObject): string {
	return resolveTokenDatabasePath(String(credentials.tokenDatabasePath || ''));
}

export class SqliteTokenStoreService {
	private database?: sqlite3.Database;

	public constructor(private readonly databasePath: string) {}

	public async connect(): Promise<void> {
		if (this.database) {
			return;
		}

		this.database = await new Promise((resolve, reject) => {
			const db = new sqlite3.Database(this.databasePath, (error) => {
				if (error) {
					reject(new ZaloNodeError('DATABASE_ERROR', `Unable to open token database: ${error.message}`));
					return;
				}
				resolve(db);
			});
		});
	}

	public async close(): Promise<void> {
		const db = this.database;
		this.database = undefined;
		if (!db) {
			return;
		}

		await new Promise<void>((resolve) => db.close(() => resolve()));
	}

	public async initialize(): Promise<void> {
		await this.exec(TOKEN_TABLE_SQL);
	}

	public async beginImmediate(): Promise<void> {
		await this.exec('BEGIN IMMEDIATE');
	}

	public async commit(): Promise<void> {
		await this.exec('COMMIT');
	}

	public async rollback(): Promise<void> {
		await this.exec('ROLLBACK');
	}

	public async getToken(accountId: string): Promise<TokenRow | null> {
		const row = await this.get<RawTokenRow>('SELECT * FROM zalo_oauth_tokens WHERE account_id = ?', [accountId]);
		return row ? this.mapRow(row) : null;
	}

	public async listTokens(): Promise<TokenSummary[]> {
		const rows = await this.all<RawTokenSummary>(
			`SELECT account_id,
					oa_id,
					app_id,
					access_token_expires_at,
					refresh_token_expires_at,
					updated_at
			 FROM zalo_oauth_tokens
			 ORDER BY account_id`,
		);
		return rows.map((row) => ({
			...row,
			access_token_expires_at: row.access_token_expires_at ? new Date(row.access_token_expires_at) : null,
			refresh_token_expires_at: row.refresh_token_expires_at ? new Date(row.refresh_token_expires_at) : null,
		}));
	}

	public async deleteTokens(accountIds: string[]): Promise<number> {
		if (accountIds.length === 0) {
			return 0;
		}

		const placeholders = accountIds.map(() => '?').join(', ');
		return this.run(`DELETE FROM zalo_oauth_tokens WHERE account_id IN (${placeholders})`, accountIds);
	}

	public async saveToken(input: SaveTokenInput): Promise<void> {
		await this.run(
			`INSERT INTO zalo_oauth_tokens (
				account_id,
				oa_id,
				app_id,
				app_secret,
				access_token,
				refresh_token,
				access_token_expires_at,
				refresh_token_expires_at,
				updated_at
			)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
			ON CONFLICT(account_id)
			DO UPDATE SET
				oa_id = excluded.oa_id,
				app_id = excluded.app_id,
				app_secret = excluded.app_secret,
				access_token = excluded.access_token,
				refresh_token = excluded.refresh_token,
				access_token_expires_at = excluded.access_token_expires_at,
				refresh_token_expires_at = excluded.refresh_token_expires_at,
				updated_at = datetime('now')`,
			[
				input.accountId,
				input.oaId || null,
				input.appId,
				input.appSecret,
				input.accessToken,
				input.refreshToken,
				input.accessTokenExpiresAt.toISOString(),
				input.refreshTokenExpiresAt.toISOString(),
			],
		);
	}

	public async updateRotatedToken(
		accountId: string,
		accessToken: string,
		refreshToken: string,
		accessTokenExpiresAt: Date,
		refreshTokenExpiresAt: Date,
	): Promise<void> {
		await this.run(
			`UPDATE zalo_oauth_tokens
			 SET access_token = ?,
				 refresh_token = ?,
				 access_token_expires_at = ?,
				 refresh_token_expires_at = ?,
				 updated_at = datetime('now')
			 WHERE account_id = ?`,
			[
				accessToken,
				refreshToken,
				accessTokenExpiresAt.toISOString(),
				refreshTokenExpiresAt.toISOString(),
				accountId,
			],
		);
	}

	private async exec(sql: string): Promise<void> {
		const db = this.getDatabase();
		await new Promise<void>((resolve, reject) => {
			db.exec(sql, (error) => {
				if (error) {
					reject(new ZaloNodeError('DATABASE_ERROR', `Token database query failed: ${error.message}`));
					return;
				}
				resolve();
			});
		});
	}

	private async run(sql: string, params: unknown[] = []): Promise<number> {
		const db = this.getDatabase();
		return new Promise<number>((resolve, reject) => {
			db.run(sql, params, function (error) {
				if (error) {
					reject(new ZaloNodeError('DATABASE_ERROR', `Token database query failed: ${error.message}`));
					return;
				}
				resolve(this.changes);
			});
		});
	}

	private async get<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
		const db = this.getDatabase();
		return new Promise<T | undefined>((resolve, reject) => {
			db.get(sql, params, (error, row: T | undefined) => {
				if (error) {
					reject(new ZaloNodeError('DATABASE_ERROR', `Token database query failed: ${error.message}`));
					return;
				}
				resolve(row);
			});
		});
	}

	private async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
		const db = this.getDatabase();
		return new Promise<T[]>((resolve, reject) => {
			db.all(sql, params, (error, rows: T[]) => {
				if (error) {
					reject(new ZaloNodeError('DATABASE_ERROR', `Token database query failed: ${error.message}`));
					return;
				}
				resolve(rows);
			});
		});
	}

	private getDatabase(): sqlite3.Database {
		if (!this.database) {
			throw new ZaloNodeError('DATABASE_ERROR', 'Token database is not connected');
		}
		return this.database;
	}

	private mapRow(row: RawTokenRow): TokenRow {
		return {
			...row,
			access_token_expires_at: row.access_token_expires_at ? new Date(row.access_token_expires_at) : null,
			refresh_token_expires_at: row.refresh_token_expires_at ? new Date(row.refresh_token_expires_at) : null,
		};
	}
}
