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
	treasury: Address;
	collector: Address;
	payoutsAddress: Address;
	usdcAddress: Address;
	escrowToken: Address;
	payoutsToken: Address;
	relayerIsPayoutsGuardian: boolean;
	poster: { address: Address; holdsRole: boolean } | null;
	payoutChangeDelaySeconds: number;
	withdrawalDelaySeconds: number;
	signatureLifetimesSeconds: readonly number[];
	claimLimits: ClaimLimits;
	maximumExposureMicroUsd: bigint;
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
		...(isAddressEqual(check.relayer, check.treasury)
			? [`SETTLEMENT_RELAYER_ADDRESS ${check.relayer} is the payouts treasury`]
			: []),
		...(isAddressEqual(check.collector, check.payoutsAddress)
			? []
			: [
					`the escrow collects into ${check.collector}, not SETTLEMENT_SUPPLIER_PAYOUTS_ADDRESS ${check.payoutsAddress}`,
				]),
	];
}

function windowProblems(check: EscrowTermsCheck): string[] {
	const longest = Math.max(...check.signatureLifetimesSeconds);
	const exitEpochs =
		BigInt(check.withdrawalDelaySeconds) / BigInt(CLAIM_LIMIT_WINDOW);
	const customerExitCapacity = check.claimLimits.customerHourly * exitEpochs;
	return [
		...(longest < check.payoutChangeDelaySeconds
			? []
			: [
					`host signatures may live ${longest} seconds, not less than the payout change delay of ${check.payoutChangeDelaySeconds} seconds`,
				]),
		...(customerExitCapacity >= check.maximumExposureMicroUsd
			? []
			: [
					`the escrow's per-customer claim limit lets Snapflow collect ${customerExitCapacity} micro-USD from one customer within the withdrawal delay, less than the largest exposure ceiling of ${check.maximumExposureMicroUsd} micro-USD`,
				]),
	];
}

function tokenProblems(check: EscrowTermsCheck): string[] {
	return [
		...(isAddressEqual(check.escrowToken, check.usdcAddress)
			? []
			: [
					`the escrow holds token ${check.escrowToken}, not SETTLEMENT_USDC_ADDRESS ${check.usdcAddress}`,
				]),
		...(isAddressEqual(check.payoutsToken, check.usdcAddress)
			? []
			: [
					`the payouts contract holds token ${check.payoutsToken}, not SETTLEMENT_USDC_ADDRESS ${check.usdcAddress}`,
				]),
	];
}

function payoutsRoleProblems(check: EscrowTermsCheck): string[] {
	return [
		...(check.relayerIsPayoutsGuardian
			? []
			: [
					`SETTLEMENT_RELAYER_ADDRESS ${check.relayer} is not the payouts contract's guardian`,
				]),
		...(check.poster === null || check.poster.holdsRole
			? []
			: [
					`SETTLEMENT_POSTER_PRIVATE_KEY (address ${check.poster.address}) is not the payouts contract's poster`,
				]),
	];
}

export function escrowTermsProblems(check: EscrowTermsCheck): string[] {
	return [
		...domainProblems(check),
		...tokenProblems(check),
		...payoutsRoleProblems(check),
		...roleProblems(check),
		...windowProblems(check),
	];
}
