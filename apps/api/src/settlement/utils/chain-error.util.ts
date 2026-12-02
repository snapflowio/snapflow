/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Logger, ServiceUnavailableException } from '@nestjs/common';
import {
	type Abi,
	BaseError,
	ContractFunctionRevertedError,
	decodeErrorResult,
	ExecutionRevertedError,
	type Hex,
	HttpRequestError,
	InternalRpcError,
	isHex,
	LimitExceededRpcError,
	RawContractError,
	RpcRequestError,
	TimeoutError,
} from 'viem';
import { SettlementErrorCode } from '../constants/payment-channel.constants';

const SOLIDITY_REVERT_ERROR = 'Error';

export function isChainUnreachable(error: unknown): boolean {
	return (
		error instanceof BaseError &&
		error.walk(
			(cause) =>
				cause instanceof HttpRequestError || cause instanceof TimeoutError
		) !== null
	);
}

export function isDefinitiveRevert(error: unknown): error is BaseError {
	return (
		error instanceof BaseError &&
		error.walk(
			(cause) =>
				cause instanceof ContractFunctionRevertedError ||
				cause instanceof ExecutionRevertedError ||
				cause instanceof RawContractError
		) !== null &&
		error.walk(
			(cause) =>
				cause instanceof InternalRpcError ||
				cause instanceof LimitExceededRpcError
		) === null
	);
}

export async function withSettlementChain<T>(
	logger: Logger,
	work: () => Promise<T>
): Promise<T> {
	try {
		return await work();
	} catch (error) {
		if (!isChainUnreachable(error)) throw error;
		logger.error('Could not reach the settlement chain', error);
		throw new ServiceUnavailableException(
			{
				code: SettlementErrorCode.CHAIN_UNAVAILABLE,
				message: 'The settlement chain is unreachable; retry shortly',
			},
			{ cause: error }
		);
	}
}

export function contractRevertReason(error: unknown): string {
	if (!(error instanceof BaseError)) throw error;
	const reverted = error.walk(
		(cause) => cause instanceof ContractFunctionRevertedError
	);
	if (reverted instanceof ContractFunctionRevertedError) {
		return reverted.data?.errorName ?? reverted.reason ?? reverted.shortMessage;
	}
	return error.shortMessage;
}

function revertData(error: BaseError): Hex | undefined {
	const raw = error.walk((cause) => cause instanceof RawContractError);
	if (raw instanceof RawContractError) {
		return typeof raw.data === 'object' ? raw.data.data : raw.data;
	}
	const rpc = error.walk(
		(cause) => cause instanceof RpcRequestError && isHex(cause.data)
	);
	return rpc instanceof RpcRequestError && isHex(rpc.data)
		? rpc.data
		: undefined;
}

export function callRevertReason(error: unknown, abi: Abi): string {
	if (!(error instanceof BaseError)) throw error;
	const data = revertData(error);
	if (data === undefined) return error.shortMessage;
	try {
		const { errorName, args } = decodeErrorResult({ abi, data });
		const [first] = args ?? [];
		return errorName === SOLIDITY_REVERT_ERROR && typeof first === 'string'
			? first
			: errorName;
	} catch {
		return error.shortMessage;
	}
}
