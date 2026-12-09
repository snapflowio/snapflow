/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CLAIM_LIMIT_WINDOW,
	type ClaimLimits,
	ESCROW_DOMAIN_NAME,
	ESCROW_DOMAIN_VERSION,
	HOST_EXIT_WINDOW,
} from '@snapflow/contracts/escrow';
import { type Address, isAddressEqual } from 'viem';

export interface EscrowDomainReading {
	name: string;
	version: string;
	chainId: bigint;
	verifyingContract: Address;
}

export interface EscrowTermsCheck {
	domain: EscrowDomainReading;
	chainId: number;
	escrowAddress: Address;
	relayer: Address;
	relayerIsGuardian: boolean;
	relayerIsAdmin: boolean;
	feeReceiver: Address;
	payoutChangeDelaySeconds: number;
	signatureLifetimesSeconds: readonly number[];
	claimLimits: ClaimLimits;
	maximumHostFloatMicroUsd: bigint;
}

function domainProblems(check: EscrowTermsCheck): string[] {
	const { domain } = check;
	return domain.name === ESCROW_DOMAIN_NAME &&
		domain.version === ESCROW_DOMAIN_VERSION &&
		domain.chainId === BigInt(check.chainId) &&
		isAddressEqual(domain.verifyingContract, check.escrowAddress)
		? []
		: [
				`the escrow's EIP-712 domain is ${domain.name} ${domain.version} on chain ${domain.chainId} at ${domain.verifyingContract}, not ${ESCROW_DOMAIN_NAME} ${ESCROW_DOMAIN_VERSION} on chain ${check.chainId} at ${check.escrowAddress}`,
			];
}

function roleProblems(check: EscrowTermsCheck): string[] {
	return [
		...(check.relayerIsGuardian
			? []
			: [
					`SETTLEMENT_RELAYER_ADDRESS ${check.relayer} is not the escrow's guardian`,
				]),
		...(check.relayerIsAdmin
			? [
					`SETTLEMENT_RELAYER_ADDRESS ${check.relayer} holds the escrow's admin role`,
				]
			: []),
		...(isAddressEqual(check.relayer, check.feeReceiver)
			? [
					`SETTLEMENT_RELAYER_ADDRESS ${check.relayer} is the escrow's fee receiver`,
				]
			: []),
	];
}

function windowProblems(check: EscrowTermsCheck): string[] {
	const longest = Math.max(...check.signatureLifetimesSeconds);
	const exitEpochs = HOST_EXIT_WINDOW / CLAIM_LIMIT_WINDOW;
	const hostExitCapacity = check.claimLimits.hostHourly * exitEpochs;
	const customerExitCapacity = check.claimLimits.customerHourly * exitEpochs;
	return [
		...(longest < check.payoutChangeDelaySeconds
			? []
			: [
					`host signatures may live ${longest} seconds, not less than the escrow's payout change delay of ${check.payoutChangeDelaySeconds} seconds`,
				]),
		...(hostExitCapacity >= check.maximumHostFloatMicroUsd
			? []
			: [
					`the escrow's per-host claim limit lets a host claim ${hostExitCapacity} micro-USD within HOST_EXIT_WINDOW, less than the largest exposure ceiling of ${check.maximumHostFloatMicroUsd} micro-USD`,
				]),
		...(customerExitCapacity >= check.maximumHostFloatMicroUsd
			? []
			: [
					`the escrow's per-customer claim limit lets hosts claim ${customerExitCapacity} micro-USD from one customer within HOST_EXIT_WINDOW, less than the largest exposure ceiling of ${check.maximumHostFloatMicroUsd} micro-USD`,
				]),
	];
}

export function escrowTermsProblems(check: EscrowTermsCheck): string[] {
	return [
		...domainProblems(check),
		...roleProblems(check),
		...windowProblems(check),
	];
}
