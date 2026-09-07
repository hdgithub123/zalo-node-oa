import {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { toNodeOperationError } from '../../utils/errors';
import { createTokenServices, getStringParameter, safeSuccessJson, secondsFromInterval } from '../helpers';

export class ZaloTokenRefresh implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Zalo Token Refresh',
		name: 'zaloTokenRefresh',
		icon: 'fa:sync',
		group: ['transform'],
		version: 1,
		description: 'Refresh a stored Zalo OA access token by account ID',
		defaults: {
			name: 'Zalo Token Refresh',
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
				displayName: 'Account ID',
				name: 'accountId',
				type: 'string',
				default: '',
				required: true,
			},
			{
				displayName: 'Refresh Before Expiry',
				name: 'refreshBeforeValue',
				type: 'number',
				default: 5,
				required: true,
			},
			{
				displayName: 'Refresh Before Unit',
				name: 'refreshBeforeUnit',
				type: 'options',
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
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const credentials = await this.getCredentials('zaloOAApi');

		for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
			try {
				const accountId = getStringParameter(this, 'accountId', itemIndex, 'Account ID');
				const refreshBeforeValue = Number(this.getNodeParameter('refreshBeforeValue', itemIndex, 5));
				const refreshBeforeUnit = String(this.getNodeParameter('refreshBeforeUnit', itemIndex, 'minutes'));
				const forceRefresh = this.getNodeParameter('forceRefresh', itemIndex, false) as boolean;
				const safetyMarginSeconds = secondsFromInterval(refreshBeforeValue, refreshBeforeUnit);
				const services = await createTokenServices(credentials);

				try {
					const token = await services.tokenService.refreshToken(accountId, safetyMarginSeconds, forceRefresh);
					returnData.push(
						safeSuccessJson({
							success: true,
							accountId,
							refreshed: token.refreshed,
							expiresAt: token.expiresAt?.toISOString() ?? null,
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
