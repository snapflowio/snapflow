/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';

export interface HostOwed {
	hostOrganizationId: string;
	postableMicroUsd: bigint;
	owedMicroUsd: bigint;
}

export interface BlockedPosition {
	caseId: string;
	organizationId: string;
	reducedMicroUsd: bigint;
	transferredEarningsMicroUsd: bigint;
	transferredUnpostedMicroUsd: bigint;
}

export interface ReductionInFlight {
	sanctionsCaseId: string | null;
	reserved: boolean;
	mined: boolean;
	amountMicroUsd: bigint;
	takenMicroUsd: bigint;
}

export interface MarginInputs {
	freeMicroUsd: bigint;
	claimedUnallocatedMicroUsd: bigint;
	hosts: readonly HostOwed[];
	stoppedOrganizationIds: ReadonlySet<string>;
	blocked: readonly BlockedPosition[];
	reductionsInFlight: readonly ReductionInFlight[];
	blockedSafeBalanceMicroUsd: bigint | null;
	consumptionTaxMicroUsd: bigint;
	refundsPendingMicroUsd: bigint;
	prepaidMicroUsd: bigint;
}

export interface MarginView {
	freeMicroUsd: bigint;
	hostReductionsPendingMicroUsd: bigint;
	owedToHostsMicroUsd: bigint;
	blockedMicroUsd: bigint;
	blockedInSafeMicroUsd: bigint;
	blockedSafeBalanceMicroUsd: bigint | null;
	consumptionTaxMicroUsd: bigint;
	refundsPendingMicroUsd: bigint;
	prepaidMicroUsd: bigint;
	spendableMicroUsd: bigint;
	withdrawableMicroUsd: bigint;
	shortfallMicroUsd: bigint;
}

function sum(amounts: readonly bigint[]): bigint {
	return amounts.reduce((total, amount) => total + amount, 0n);
}

export interface MinedClaim {
	channelId: string;
	amountMicroUsd: bigint;
	cumulativeMicroUsd: bigint;
}

export function unrecordedClaimsMicroUsd(
	claims: readonly MinedClaim[],
	recordedMicroUsd: ReadonlyMap<string, bigint>
): bigint {
	return sum(
		claims.map(({ channelId, amountMicroUsd, cumulativeMicroUsd }) =>
			maxBigInt(
				minBigInt(
					cumulativeMicroUsd - (recordedMicroUsd.get(channelId) ?? 0n),
					amountMicroUsd
				),
				0n
			)
		)
	);
}

export function marginView(inputs: MarginInputs): MarginView {
	const {
		freeMicroUsd,
		blockedSafeBalanceMicroUsd,
		consumptionTaxMicroUsd,
		refundsPendingMicroUsd,
		prepaidMicroUsd,
	} = inputs;
	const stopped = inputs.stoppedOrganizationIds;
	const transferredUnposted = new Map<string, bigint>();
	for (const position of inputs.blocked) {
		transferredUnposted.set(
			position.organizationId,
			(transferredUnposted.get(position.organizationId) ?? 0n) +
				position.transferredUnpostedMicroUsd
		);
	}
	const owedToHostsMicroUsd =
		inputs.claimedUnallocatedMicroUsd +
		sum(
			inputs.hosts
				.filter(({ hostOrganizationId }) => !stopped.has(hostOrganizationId))
				.map(({ owedMicroUsd }) => owedMicroUsd)
		);
	const unpostedAwaitingTransfer = sum(
		inputs.hosts
			.filter(({ hostOrganizationId }) => stopped.has(hostOrganizationId))
			.map(({ hostOrganizationId, postableMicroUsd }) =>
				maxBigInt(
					0n,
					postableMicroUsd - (transferredUnposted.get(hostOrganizationId) ?? 0n)
				)
			)
	);
	const neverTaken = new Map<string, bigint>();
	for (const reduction of inputs.reductionsInFlight) {
		if (reduction.sanctionsCaseId === null) continue;
		neverTaken.set(
			reduction.sanctionsCaseId,
			(neverTaken.get(reduction.sanctionsCaseId) ?? 0n) +
				reduction.amountMicroUsd -
				reduction.takenMicroUsd
		);
	}
	const earningsAwaitingTransfer = sum(
		inputs.blocked.map((position) =>
			maxBigInt(
				0n,
				position.reducedMicroUsd -
					(neverTaken.get(position.caseId) ?? 0n) -
					position.transferredEarningsMicroUsd
			)
		)
	);
	const hostReductionsPendingMicroUsd = sum(
		inputs.reductionsInFlight
			.filter(({ reserved, mined }) => reserved && !mined)
			.map(({ takenMicroUsd }) => takenMicroUsd)
	);
	const blockedInSafeMicroUsd = sum(
		inputs.blocked.map(
			(position) =>
				position.transferredEarningsMicroUsd +
				position.transferredUnpostedMicroUsd
		)
	);
	const leftSafeUnrecorded =
		blockedSafeBalanceMicroUsd === null
			? 0n
			: maxBigInt(0n, blockedInSafeMicroUsd - blockedSafeBalanceMicroUsd);
	const blockedMicroUsd =
		earningsAwaitingTransfer + unpostedAwaitingTransfer + leftSafeUnrecorded;
	const reserved =
		owedToHostsMicroUsd +
		blockedMicroUsd +
		consumptionTaxMicroUsd +
		refundsPendingMicroUsd +
		prepaidMicroUsd;
	const available = freeMicroUsd + hostReductionsPendingMicroUsd;
	const spendableMicroUsd = maxBigInt(0n, available - reserved);
	return {
		freeMicroUsd,
		hostReductionsPendingMicroUsd,
		owedToHostsMicroUsd,
		blockedMicroUsd,
		blockedInSafeMicroUsd,
		blockedSafeBalanceMicroUsd,
		consumptionTaxMicroUsd,
		refundsPendingMicroUsd,
		prepaidMicroUsd,
		spendableMicroUsd,
		withdrawableMicroUsd: minBigInt(spendableMicroUsd, freeMicroUsd),
		shortfallMicroUsd: maxBigInt(0n, reserved - available),
	};
}
