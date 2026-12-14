/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { BaseError, ContractFunctionRevertedError, type Hash } from 'viem';
import { SnapflowError } from './snapflow-error';

export const EscrowTransactionOutcome = {
	Reverted: 'transaction_reverted',
	Replaced: 'transaction_replaced',
	Unconfirmed: 'transaction_unconfirmed',
} as const;

export type EscrowTransactionOutcome =
	(typeof EscrowTransactionOutcome)[keyof typeof EscrowTransactionOutcome];

export class SnapflowEscrowError extends SnapflowError {
	public readonly contractError?: string;
	public readonly transactionHash?: Hash;
	public readonly transactionOutcome?: EscrowTransactionOutcome;
	public readonly functionName?: string;
	public readonly walletTransactionId?: string;

	constructor(
		message: string,
		details: Pick<
			SnapflowEscrowError,
			| 'contractError'
			| 'transactionHash'
			| 'transactionOutcome'
			| 'functionName'
			| 'walletTransactionId'
		>,
		cause?: unknown
	) {
		super(message, undefined, undefined, details.contractError, { cause });
		this.contractError = details.contractError;
		this.transactionHash = details.transactionHash;
		this.transactionOutcome = details.transactionOutcome;
		this.functionName = details.functionName;
		this.walletTransactionId = details.walletTransactionId;
	}
}

function revertedContractError(error: BaseError): string | undefined {
	const reverted = error.walk(
		(cause) => cause instanceof ContractFunctionRevertedError
	);
	return reverted instanceof ContractFunctionRevertedError
		? (reverted.data?.errorName ?? reverted.reason)
		: undefined;
}

export function toEscrowError(
	error: unknown,
	transactionHash?: Hash
): SnapflowEscrowError {
	if (error instanceof SnapflowEscrowError) {
		return error;
	}
	if (error instanceof BaseError) {
		return new SnapflowEscrowError(
			error.shortMessage,
			{ contractError: revertedContractError(error), transactionHash },
			error
		);
	}
	return new SnapflowEscrowError(
		error instanceof Error ? error.message : String(error),
		{ transactionHash },
		error
	);
}
