/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Abi,
	BaseError,
	ContractFunctionRevertedError,
	decodeErrorResult,
	ExecutionRevertedError,
	type Hex,
	InternalRpcError,
	isHex,
	LimitExceededRpcError,
	RawContractError,
	RpcRequestError,
} from 'viem';
import { CONTRACT_REFUSAL_REASON } from '../constants/contract-refusal.constants';
import { SETTLEMENT_CONTRACTS_ABI } from '../constants/escrow.constants';

const SOLIDITY_REVERT_ERROR = 'Error';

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

function isRefusalName(
	name: string
): name is keyof typeof CONTRACT_REFUSAL_REASON {
	return Object.hasOwn(CONTRACT_REFUSAL_REASON, name);
}

export function settlementRefusalReason(error: unknown): string {
	const reason = callRevertReason(error, SETTLEMENT_CONTRACTS_ABI);
	return isRefusalName(reason)
		? (CONTRACT_REFUSAL_REASON[reason] ?? reason)
		: reason;
}
