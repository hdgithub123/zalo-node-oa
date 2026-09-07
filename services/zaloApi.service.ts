import axios, { AxiosError, type AxiosInstance } from 'axios';
import {
	DEFAULT_ZALO_OAUTH_BASE_URL,
	OA_ACCESS_TOKEN_TTL_SECONDS,
	OA_REFRESH_TOKEN_TTL_SECONDS,
} from '../utils/constants';
import {
	isRetryableStatus,
	mapHttpStatusToErrorCode,
	sanitizeErrorMessage,
	ZaloNodeError,
} from '../utils/errors';

export interface OAuthTokenResponse {
	access_token: string;
	refresh_token: string;
	expires_in: string | number;
}

export class ZaloApiService {
	private readonly oauthBaseUrl: string;
	private readonly http: AxiosInstance;

	public constructor(
		oauthBaseUrl = process.env.ZALO_OAUTH_BASE_URL,
	) {
		this.oauthBaseUrl = oauthBaseUrl || DEFAULT_ZALO_OAUTH_BASE_URL;
		this.http = axios.create({ timeout: 15000 });
	}

	public getAuthorizationUrl(input: {
		appId: string;
		redirectUri: string;
		codeChallenge: string;
		state?: string;
	}): string {
		const url = new URL('/v4/oa/permission', this.oauthBaseUrl);
		url.searchParams.set('app_id', input.appId);
		url.searchParams.set('redirect_uri', input.redirectUri);
		url.searchParams.set('code_challenge', input.codeChallenge);
		if (input.state) {
			url.searchParams.set('state', input.state);
		}
		return url.toString();
	}

	public async exchangeAuthorizationCode(input: {
		appId: string;
		appSecret: string;
		code: string;
		codeVerifier: string;
	}): Promise<OAuthTokenResponse> {
		return this.requestToken(input.appSecret, {
			app_id: input.appId,
			code: input.code,
			grant_type: 'authorization_code',
			code_verifier: input.codeVerifier,
		});
	}

	public async refreshAccessToken(input: {
		appId: string;
		appSecret: string;
		refreshToken: string;
	}): Promise<OAuthTokenResponse> {
		return this.requestToken(input.appSecret, {
			app_id: input.appId,
			refresh_token: input.refreshToken,
			grant_type: 'refresh_token',
		});
	}

	public buildTokenDates(expiresIn: string | number, issuedAt = new Date()): {
		accessTokenExpiresAt: Date;
		refreshTokenExpiresAt: Date;
	} {
		const expiresSeconds = Number(expiresIn) || OA_ACCESS_TOKEN_TTL_SECONDS;
		return {
			accessTokenExpiresAt: new Date(issuedAt.getTime() + expiresSeconds * 1000),
			refreshTokenExpiresAt: new Date(issuedAt.getTime() + OA_REFRESH_TOKEN_TTL_SECONDS * 1000),
		};
	}

	private async requestToken(secretKey: string, body: Record<string, string>): Promise<OAuthTokenResponse> {
		const response = await this.requestWithRetry<OAuthTokenResponse>({
			method: 'POST',
			url: `${this.oauthBaseUrl}/v4/oa/access_token`,
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded',
				secret_key: secretKey,
			},
			data: new URLSearchParams(body),
		});

		if (!response.access_token || !response.refresh_token) {
			throw new ZaloNodeError('AUTHENTICATION_ERROR', 'Zalo token response did not include required token fields');
		}

		return response;
	}

	private async requestWithRetry<T>(config: {
		method: 'GET' | 'POST';
		url: string;
		headers?: Record<string, string>;
		params?: Record<string, string>;
		data?: unknown;
	}): Promise<T> {
		let lastError: unknown;
		for (let attempt = 0; attempt < 3; attempt += 1) {
			try {
				const response = await this.http.request<T>(config);
				return response.data;
			} catch (error) {
				lastError = error;
				const axiosError = error as AxiosError;
				const status = axiosError.response?.status;
				if (!isRetryableStatus(status) || attempt === 2) {
					break;
				}
				await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
			}
		}

		if (lastError instanceof AxiosError) {
			const status = lastError.response?.status;
			const responseMessage =
				typeof lastError.response?.data === 'object' && lastError.response?.data !== null
					? JSON.stringify(lastError.response.data)
					: lastError.message;
			throw new ZaloNodeError(
				mapHttpStatusToErrorCode(status),
				sanitizeErrorMessage(`Zalo HTTP request failed: ${responseMessage}`),
				status,
			);
		}

		throw new ZaloNodeError('NETWORK_ERROR', 'Zalo HTTP request failed');
	}
}
