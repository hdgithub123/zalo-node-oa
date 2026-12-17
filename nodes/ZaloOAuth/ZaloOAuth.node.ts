import {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { ZaloApiService } from '../../services/zaloApi.service';
import { assertNotEmpty, toNodeOperationError } from '../../utils/errors';
import { createTokenServices, getStringParameter, safeSuccessJson } from '../helpers';

export class ZaloOAuth implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Zalo OAuth',
		name: 'zaloOAuth',
		icon: 'fa:key',
		group: ['transform'],
		version: 1,
		description: 'Generate Zalo OA authorization URLs and exchange OAuth authorization codes',
		defaults: {
			name: 'Zalo OAuth',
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
					{ name: 'Generate Authorization URL', value: 'generateAuthorizationUrl', action: 'Generate authorization URL' },
					{ name: 'Exchange Authorization Code', value: 'exchangeAuthorizationCode', action: 'Exchange authorization code' },
				],
				default: 'generateAuthorizationUrl',
			},
			{
				displayName: 'Account ID',
				name: 'accountId',
				type: 'string',
				default: '',
				required: true,
				description: 'Unique key used later by the Zalo OA credential',
			},
			{
				displayName: 'OAuth Redirect URI',
				name: 'redirectUri',
				type: 'string',
				default: '',
				required: true,
			},
			{
				displayName: 'Code Challenge',
				name: 'codeChallenge',
				type: 'string',
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['generateAuthorizationUrl'],
					},
				},
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'string',
				default: '',
				displayOptions: {
					show: {
						operation: ['generateAuthorizationUrl'],
					},
				},
			},
			{
				displayName: 'Authorization Code',
				name: 'authorizationCode',
				type: 'string',
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['exchangeAuthorizationCode'],
					},
				},
			},
			{
				displayName: 'Code Verifier',
				name: 'codeVerifier',
				type: 'string',
				typeOptions: { password: true },
				default: '',
				required: true,
				displayOptions: {
					show: {
						operation: ['exchangeAuthorizationCode'],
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
						operation: ['exchangeAuthorizationCode'],
					},
				},
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const credentials = await this.getCredentials('zaloOAApi');
		const appId = String(credentials.appId || '').trim();
		const appSecret = String(credentials.secretKey || '').trim();
		assertNotEmpty(appId, 'App ID');

		for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
			try {
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const accountId = getStringParameter(this, 'accountId', itemIndex, 'Account ID');

				if (operation === 'generateAuthorizationUrl') {
					const redirectUri = getStringParameter(this, 'redirectUri', itemIndex, 'OAuth Redirect URI');
					const codeChallenge = getStringParameter(this, 'codeChallenge', itemIndex, 'Code Challenge');
					const state = String(this.getNodeParameter('state', itemIndex, '')).trim();
					const apiService = new ZaloApiService();
					returnData.push(
						safeSuccessJson({
							success: true,
							accountId,
							authorizationUrl: apiService.getAuthorizationUrl({
								appId,
								redirectUri,
								codeChallenge,
								state: state || accountId,
							}),
						}),
					);
					continue;
				}

				assertNotEmpty(appSecret, 'Secret Key');
				const services = await createTokenServices(credentials);
				try {
					const authorizationCode = getStringParameter(this, 'authorizationCode', itemIndex, 'Authorization Code');
					const codeVerifier = getStringParameter(this, 'codeVerifier', itemIndex, 'Code Verifier');
					const oaId = String(this.getNodeParameter('oaId', itemIndex, '')).trim();
					const tokenResponse = await services.apiService.exchangeAuthorizationCode({
						appId,
						appSecret,
						code: authorizationCode,
						codeVerifier,
					});
					const dates = services.apiService.buildTokenDates(tokenResponse.expires_in);

					await services.tokenService.saveToken({
						accountId,
						oaId,
						appId,
						appSecret,
						accessToken: tokenResponse.access_token,
						refreshToken: tokenResponse.refresh_token,
						accessTokenExpiresAt: dates.accessTokenExpiresAt,
						refreshTokenExpiresAt: dates.refreshTokenExpiresAt,
					});

					returnData.push(
						safeSuccessJson({
							success: true,
							accountId,
							oaId: oaId || null,
							accessTokenExpiresAt: dates.accessTokenExpiresAt.toISOString(),
							refreshTokenExpiresAt: dates.refreshTokenExpiresAt.toISOString(),
						}),
					);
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
