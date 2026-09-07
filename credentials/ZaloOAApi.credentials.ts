import {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ZaloOAApi implements ICredentialType {
	name = 'zaloOAApi';
	displayName = 'Zalo OA API';
	documentationUrl = 'https://developers.zalo.me/docs/api/official-account-api-230';
	properties: INodeProperties[] = [
		{
			displayName: 'App ID',
			name: 'appId',
			type: 'string',
			default: '',
		},
		{
			displayName: 'Secret Key',
			name: 'secretKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
		},
		{
			displayName: 'Use OAuth Token Store',
			name: 'useOAuthTokenStore',
			type: 'boolean',
			default: false,
			description: 'Automatically load and refresh tokens saved by the Zalo OAuth node',
		},
		{
			displayName: 'Account ID',
			name: 'accountId',
			type: 'string',
			default: '',
			description: 'Unique key used to store this OA token set',
			displayOptions: {
				show: {
					useOAuthTokenStore: [true],
				},
			},
		},
		{
			displayName: 'Token Database Path',
			name: 'tokenDatabasePath',
			type: 'string',
			default: '',
			placeholder: 'zalo-oauth-tokens.sqlite',
			description: 'SQLite file used to persist OAuth tokens. Leave empty to use zalo-oauth-tokens.sqlite in the n8n working directory.',
			displayOptions: {
				show: {
					useOAuthTokenStore: [true],
				},
			},
		},
		{
			displayName: 'Access Token',
			name: 'accessToken',
			type: 'string',
			default: '',
			description: 'Official Account access token from Zalo OA',
			typeOptions: {
				password: true,
			},
			displayOptions: {
				hide: {
					useOAuthTokenStore: [true],
				},
			},
		},
		{
			displayName: 'Refresh Token',
			name: 'refreshToken',
			type: 'string',
			default: '',
			description: 'Refresh token for manual token management',
			typeOptions: {
				password: true,
			},
			displayOptions: {
				hide: {
					useOAuthTokenStore: [true],
				},
			},
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				access_token: '={{ $credentials.accessToken }}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://openapi.zalo.me/v3.0/oa',
			url: '/getprofile',
			method: 'GET',
		},
	};
}
