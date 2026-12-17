import {
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { assertNotEmpty, toNodeOperationError } from '../../utils/errors';
import { createTokenServices, getStringParameter, safeSuccessJson, secondsFromInterval } from '../helpers';

export class ZaloTokenRefresh implements INodeType {
	methods = {
		loadOptions: {
			async getStoredTokens(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const credentials = await this.getCredentials('zaloOAApi');
				const services = await createTokenServices(credentials);
				try {
					await services.tokenStore.initialize();
					const tokens = await services.tokenStore.listTokens();
					return tokens.map((token) => ({
						name: `${token.account_id}${token.oa_id ? ` (${token.oa_id})` : ''}`,
						value: token.account_id,
						description: `App ID: ${token.app_id}`,
					}));
				} finally {
					await services.tokenStore.close();
				}
			},
		},
	};

	description: INodeTypeDescription = {
		displayName: 'Zalo OA Token Manager',
		name: 'zaloTokenRefresh',
		icon: 'fa:key',
		group: ['transform'],
		version: 1,
		description: 'Manage stored Zalo OA OAuth tokens',
		defaults: {
			name: 'Zalo OA Token Manager',
		},
		inputs: ['main'],
		outputs: ['main'],
		credentials: [
			{
				name: 'zaloOAApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Refresh Access Token',
						value: 'refreshAccessToken',
						description: 'Refresh a stored Zalo OA access token',
						action: 'Refresh access token',
					},
					{
						name: 'List Stored Tokens',
						value: 'listStoredTokens',
						description: 'List token records saved in the SQLite token store',
						action: 'List stored tokens',
					},
					{
						name: 'Delete Stored Token',
						value: 'deleteStoredToken',
						description: 'Delete selected token records from the SQLite token store',
						action: 'Delete stored token',
					},
					{
						name: 'Save Tokens Manually',
						value: 'saveTokensManually',
						description: 'Save an existing access token and refresh token into the token store',
						action: 'Save tokens manually',
					},
				],
				default: 'refreshAccessToken',
			},
			{
				displayName: 'Account ID',
				name: 'accountId',
				type: 'options',
				typeOptions: {
					loadOptionsMethod: 'getStoredTokens',
				},
				default: '',
				required: true,
				description: 'Choose the stored token account to refresh',
				displayOptions: {
					show: {
						operation: ['refreshAccessToken'],
					},
				},
			},
			{
				displayName: 'Refresh Before Expiry',
				name: 'refreshBeforeValue',
				type: 'number',
				default: 5,
				required: true,
				displayOptions: {
					show: {
						operation: ['refreshAccessToken'],
					},
				},
			},
			{
				displayName: 'Refresh Before Unit',
				name: 'refreshBeforeUnit',
				type: 'options',
				displayOptions: {
					show: {
						operation: ['refreshAccessToken'],
					},
				},
				options: [
					{ name: 'Minutes', value: 'minutes' },
					{ name: 'Hours', value: 'hours' },
					{ name: 'Days', value: 'days' },
				],
				default: 'minutes',
			},
			{
				displayName: 'Force Refresh',
				name: 'forceRefresh',
				type: 'boolean',
				default: false,
				displayOptions: {
					show: {
						operation: ['refreshAccessToken'],
					},
				},
			},
			{
				displayName: 'Tokens to Delete',
				name: 'tokensToDelete',
				type: 'multiOptions',
				typeOptions: {
					loadOptionsMethod: 'getStoredTokens',
				},
				default: [],
				required: true,
				description: 'Choose one or more stored token records to delete',
				displayOptions: {
					show: {
						operation: ['deleteStoredToken'],
					},
				},
			},
			{
				displayName: 'Account ID',
				name: 'manualAccountId',
				type: 'string',
				default: '',
				required: true,
				description: 'Unique key used to store this OA token set',
				displayOptions: {
					show: {
						operation: ['saveTokensManually'],
					},
				},
			},
			{
				displayName: 'Access Token',
				name: 'manualAccessToken',
				type: 'string',
				typeOptions: { password: true },
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['saveTokensManually'],
					},
				},
			},
			{
				displayName: 'Refresh Token',
				name: 'manualRefreshToken',
				type: 'string',
				typeOptions: { password: true },
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['saveTokensManually'],
					},
				},
			},
			{
				displayName: 'Access Token Expires In Hours',
				name: 'manualAccessTokenExpiresInHours',
				type: 'number',
				default: 25,
				required: true,
				displayOptions: {
					show: {
						operation: ['saveTokensManually'],
					},
				},
			},
			{
				displayName: 'Refresh Token Expires In Days',
				name: 'manualRefreshTokenExpiresInDays',
				type: 'number',
				default: 90,
				required: true,
				displayOptions: {
					show: {
						operation: ['saveTokensManually'],
					},
				},
			},
			{
				displayName: 'OA ID',
				name: 'oaId',
				type: 'string',
				default: '',
				displayOptions: {
					show: {
						operation: ['saveTokensManually'],
					},
				},
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const credentials = await this.getCredentials('zaloOAApi');

		for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
			try {
				const operation = this.getNodeParameter('operation', itemIndex, 'refreshAccessToken') as string;
				const services = await createTokenServices(credentials);

				try {
					if (operation === 'listStoredTokens') {
						await services.tokenStore.initialize();
						const tokens = await services.tokenStore.listTokens();
						if (tokens.length === 0) {
							returnData.push(safeSuccessJson({ success: true, count: 0, tokens: [] }));
						} else {
							for (const token of tokens) {
								returnData.push(
									safeSuccessJson({
										accountId: token.account_id,
										oaId: token.oa_id,
										appId: token.app_id,
										accessTokenExpiresAt: token.access_token_expires_at?.toISOString() ?? null,
										refreshTokenExpiresAt: token.refresh_token_expires_at?.toISOString() ?? null,
										updatedAt: token.updated_at,
									}),
								);
							}
						}
						continue;
					}

					if (operation === 'deleteStoredToken') {
						await services.tokenStore.initialize();
						const tokensToDelete = this.getNodeParameter('tokensToDelete', itemIndex, []) as string[];
						const deletedCount = await services.tokenStore.deleteTokens(tokensToDelete);
						returnData.push(
							safeSuccessJson({
								success: true,
								deletedCount,
								deletedAccountIds: tokensToDelete,
							}),
						);
						continue;
					}

					if (operation === 'saveTokensManually') {
						const appId = String(credentials.appId || '').trim();
						const appSecret = String(credentials.secretKey || '').trim();
						assertNotEmpty(appId, 'App ID');
						assertNotEmpty(appSecret, 'Secret Key');

						const accountId = getStringParameter(this, 'manualAccountId', itemIndex, 'Account ID');
						const accessToken = getStringParameter(this, 'manualAccessToken', itemIndex, 'Access Token');
						const refreshToken = getStringParameter(this, 'manualRefreshToken', itemIndex, 'Refresh Token');
						const oaId = String(this.getNodeParameter('oaId', itemIndex, '')).trim();
						const accessTokenHours = Number(this.getNodeParameter('manualAccessTokenExpiresInHours', itemIndex, 25));
						const refreshTokenDays = Number(this.getNodeParameter('manualRefreshTokenExpiresInDays', itemIndex, 90));
						const now = Date.now();

						await services.tokenService.saveToken({
							accountId,
							oaId,
							appId,
							appSecret,
							accessToken,
							refreshToken,
							accessTokenExpiresAt: new Date(now + accessTokenHours * 60 * 60 * 1000),
							refreshTokenExpiresAt: new Date(now + refreshTokenDays * 24 * 60 * 60 * 1000),
						});

						returnData.push(safeSuccessJson({ success: true, accountId, oaId: oaId || null }));
						continue;
					}

					const accountId = getStringParameter(this, 'accountId', itemIndex, 'Account ID');
					const refreshBeforeValue = Number(this.getNodeParameter('refreshBeforeValue', itemIndex, 5));
					const refreshBeforeUnit = String(this.getNodeParameter('refreshBeforeUnit', itemIndex, 'minutes'));
					const forceRefresh = this.getNodeParameter('forceRefresh', itemIndex, false) as boolean;
					const safetyMarginSeconds = secondsFromInterval(refreshBeforeValue, refreshBeforeUnit);
					const token = await services.tokenService.refreshToken(accountId, safetyMarginSeconds, forceRefresh);
					returnData.push(safeSuccessJson({
						success: true,
						accountId,
						refreshed: token.refreshed,
						expiresAt: token.expiresAt?.toISOString() ?? null,
					}));
				} finally {
					await services.tokenStore.close();
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: error instanceof Error ? error.message : 'Unknown error' } });
					continue;
				}
				throw toNodeOperationError(this, error, itemIndex);
			}
		}

		return [returnData];
	}
}
