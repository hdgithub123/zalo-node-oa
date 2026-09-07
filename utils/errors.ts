import { NodeOperationError, type IExecuteFunctions } from 'n8n-workflow';

export type ZaloErrorCode =
	| 'AUTHENTICATION_ERROR'
	| 'TOKEN_EXPIRED'
	| 'REFRESH_TOKEN_EXPIRED'
	| 'DATABASE_ERROR'
	| 'ZALO_API_ERROR'
	| 'INVALID_INPUT'
	| 'PERMISSION_ERROR'
	| 'RATE_LIMIT'
	| 'NETWORK_ERROR';

export class ZaloNodeError extends Error {
	public readonly code: ZaloErrorCode;
	public readonly statusCode?: number;

	public constructor(code: ZaloErrorCode, message: string, statusCode?: number) {
		super(message);
		this.name = 'ZaloNodeError';
		this.code = code;
		this.statusCode = statusCode;
	}
}

export function toNodeOperationError(
	context: IExecuteFunctions,
	error: unknown,
	itemIndex?: number,
): NodeOperationError {
	if (error instanceof NodeOperationError) {
		return error;
	}

	if (error instanceof ZaloNodeError) {
		return new NodeOperationError(context.getNode(), error.message, {
			itemIndex,
			description: `Zalo error code: ${error.code}`,
		});
	}

	const message = error instanceof Error ? error.message : 'Unknown Zalo OA node error';
	return new NodeOperationError(context.getNode(), message, { itemIndex });
}

export function assertNotEmpty(value: string, fieldName: string): void {
	if (!value || value.trim().length === 0) {
		throw new ZaloNodeError('INVALID_INPUT', `${fieldName} is required`);
	}
}

export function mapHttpStatusToErrorCode(status?: number): ZaloErrorCode {
	if (status === 401) return 'AUTHENTICATION_ERROR';
	if (status === 403) return 'PERMISSION_ERROR';
	if (status === 429) return 'RATE_LIMIT';
	if (status && status >= 500) return 'NETWORK_ERROR';
	return 'ZALO_API_ERROR';
}

export function isRetryableStatus(status?: number): boolean {
	return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

export function sanitizeErrorMessage(message: string): string {
	return message
		.replace(/access_token=[^&\s]+/gi, 'access_token=[redacted]')
		.replace(/refresh_token=[^&\s]+/gi, 'refresh_token=[redacted]')
		.replace(/secret_key[:=]\s*[^&\s]+/gi, 'secret_key=[redacted]');
}
