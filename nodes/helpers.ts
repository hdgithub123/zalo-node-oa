import type { ICredentialDataDecryptedObject, IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { SqliteTokenStoreService, getTokenStorePathFromCredentials } from '../services/sqliteTokenStore.service';
import { ZaloApiService } from '../services/zaloApi.service';
import { ZaloTokenService } from '../services/zaloToken.service';
import { assertNotEmpty, toNodeOperationError, ZaloNodeError } from '../utils/errors';

export async function createTokenServices(credentials: ICredentialDataDecryptedObject): Promise<{
	tokenStore: SqliteTokenStoreService;
	tokenService: ZaloTokenService;
	apiService: ZaloApiService;
}> {
	const tokenStore = new SqliteTokenStoreService(getTokenStorePathFromCredentials(credentials));
	await tokenStore.connect();
	const apiService = new ZaloApiService();
	return {
		tokenStore,
		tokenService: new ZaloTokenService(tokenStore, apiService),
		apiService,
	};
}

export async function getAccessTokenFromCredentials(
	context: IExecuteFunctions,
	credentials: ICredentialDataDecryptedObject,
): Promise<string> {
	if (!credentials.useOAuthTokenStore) {
		const accessToken = String(credentials.accessToken || '').trim();
		assertNotEmpty(accessToken, 'Access Token');
		return accessToken;
	}

	const accountId = String(credentials.accountId || '').trim();
	assertNotEmpty(accountId, 'Account ID');
	const services = await createTokenServices(credentials);
	try {
		const token = await services.tokenService.getValidAccessToken(accountId);
		return token.accessToken;
	} catch (error) {
		throw toNodeOperationError(context, error);
	} finally {
		await services.tokenStore.close();
	}
}

export function secondsFromInterval(value: number, unit: string): number {
	if (!Number.isFinite(value) || value < 0) {
		throw new ZaloNodeError('INVALID_INPUT', 'Refresh before expiry must be zero or greater');
	}

	if (unit === 'hours') return value * 60 * 60;
	if (unit === 'days') return value * 24 * 60 * 60;
	return value * 60;
}

export function safeSuccessJson(data: IDataObject): INodeExecutionData {
	return { json: data };
}

export function getStringParameter(context: IExecuteFunctions, name: string, itemIndex: number, fieldName: string): string {
	const value = String(context.getNodeParameter(name, itemIndex, '')).trim();
	assertNotEmpty(value, fieldName);
	return value;
}
