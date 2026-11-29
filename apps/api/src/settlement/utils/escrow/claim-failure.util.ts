/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { snapflowEscrowAbi } from '@snapflow/contracts';
import {
	AbiDecodingDataSizeTooSmallError,
	AbiErrorSignatureNotFoundError,
	type DecodeErrorResultReturnType,
	decodeErrorResult,
	type Hex,
	size,
} from 'viem';
import { UNDECODED_CLAIM_FAILURE } from '../../constants/escrow.constants';

export type ClaimFailure =
	| DecodeErrorResultReturnType<typeof snapflowEscrowAbi>['errorName']
	| typeof UNDECODED_CLAIM_FAILURE;

export const CLAIM_LIMIT_FAILURES: ReadonlySet<ClaimFailure> = new Set([
	'GlobalClaimLimitReached',
	'HostClaimLimitReached',
]);

export function claimFailureOf(reason: Hex): ClaimFailure | null {
	if (size(reason) === 0) return null;
	try {
		return decodeErrorResult({ abi: snapflowEscrowAbi, data: reason })
			.errorName;
	} catch (error) {
		if (
			error instanceof AbiErrorSignatureNotFoundError ||
			error instanceof AbiDecodingDataSizeTooSmallError
		) {
			return UNDECODED_CLAIM_FAILURE;
		}
		throw error;
	}
}
