import type { SaveTokenInput, SqliteTokenStoreService, TokenRow } from './sqliteTokenStore.service';
import { ZaloApiService } from './zaloApi.service';
import { ACCESS_TOKEN_SAFETY_MARGIN_SECONDS } from '../utils/constants';
import { ZaloNodeError } from '../utils/errors';

export interface SafeTokenResult {
	accessToken: string;
	expiresAt: Date | null;
	refreshed: boolean;
}

export class ZaloTokenService {
	public constructor(
		private readonly tokenStore: SqliteTokenStoreService,
		private readonly zaloApi = new ZaloApiService(),
	) {}

	public async saveToken(input: SaveTokenInput): Promise<void> {
		await this.tokenStore.initialize();
		await this.tokenStore.saveToken(input);
	}

	public isAccessTokenValid(
		row: Pick<TokenRow, 'access_token_expires_at'>,
		safetyMarginSeconds = ACCESS_TOKEN_SAFETY_MARGIN_SECONDS,
	): boolean {
		if (!row.access_token_expires_at) {
			return false;
		}

		return row.access_token_expires_at.getTime() - safetyMarginSeconds * 1000 > Date.now();
	}

	public async getValidAccessToken(
		accountId: string,
		safetyMarginSeconds = ACCESS_TOKEN_SAFETY_MARGIN_SECONDS,
	): Promise<SafeTokenResult> {
		await this.tokenStore.initialize();
		const row = await this.tokenStore.getToken(accountId);
		if (!row) {
			throw new ZaloNodeError('AUTHENTICATION_ERROR', `No Zalo token found for account ID "${accountId}"`);
		}

		if (this.isAccessTokenValid(row, safetyMarginSeconds)) {
			return {
				accessToken: row.access_token,
				expiresAt: row.access_token_expires_at,
				refreshed: false,
			};
		}

		return this.refreshToken(accountId, safetyMarginSeconds);
	}

	public async refreshToken(
		accountId: string,
		safetyMarginSeconds = ACCESS_TOKEN_SAFETY_MARGIN_SECONDS,
		force = false,
	): Promise<SafeTokenResult> {
		await this.tokenStore.initialize();
		await this.tokenStore.beginImmediate();
		try {
			const lockedRow = await this.tokenStore.getToken(accountId);
			if (!lockedRow) {
				throw new ZaloNodeError('AUTHENTICATION_ERROR', `No Zalo token found for account ID "${accountId}"`);
			}

			if (!force && this.isAccessTokenValid(lockedRow, safetyMarginSeconds)) {
				await this.tokenStore.commit();
				return {
					accessToken: lockedRow.access_token,
					expiresAt: lockedRow.access_token_expires_at,
					refreshed: false,
				};
			}

			if (lockedRow.refresh_token_expires_at && lockedRow.refresh_token_expires_at.getTime() <= Date.now()) {
				throw new ZaloNodeError('REFRESH_TOKEN_EXPIRED', 'Zalo refresh token has expired; authenticate the OA again');
			}

			const tokenResponse = await this.zaloApi.refreshAccessToken({
				appId: lockedRow.app_id,
				appSecret: lockedRow.app_secret,
				refreshToken: lockedRow.refresh_token,
			});
			const dates = this.zaloApi.buildTokenDates(tokenResponse.expires_in);

			await this.tokenStore.updateRotatedToken(
				accountId,
				tokenResponse.access_token,
				tokenResponse.refresh_token,
				dates.accessTokenExpiresAt,
				dates.refreshTokenExpiresAt,
			);
			await this.tokenStore.commit();

			return {
				accessToken: tokenResponse.access_token,
				expiresAt: dates.accessTokenExpiresAt,
				refreshed: true,
			};
		} catch (error) {
			await Promise.resolve(this.tokenStore.rollback()).catch(() => undefined);
			throw error;
		}
	}
}
