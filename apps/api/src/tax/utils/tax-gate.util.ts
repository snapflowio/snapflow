/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TaxFormKind } from '@snapflow/schemas/marketplace/enums/tax-form-kind.enum';
import { maxBigInt } from '../../common/utils/fixed-point.util';
import {
	type PostableCharge,
	postableMicroUsd,
} from '../../settlement/utils/earnings/earnings-allocation.util';
import {
	TAX_FORM_REQUEST_MICRO_USD,
	TAX_HOLD_MARGIN_MICRO_USD,
	TAX_REPORTING_THRESHOLD_MICRO_USD,
	W8_VALIDITY_YEARS,
} from '../constants/tax.constants';
import { TaxProfileStatus } from '../enums/tax-profile-status.enum';

const STATUSES_NEEDING_A_FORM: ReadonlySet<TaxProfileStatus> = new Set([
	TaxProfileStatus.REQUESTED,
	TaxProfileStatus.EXPIRED,
	TaxProfileStatus.INVALID,
]);

export interface TaxStanding {
	organizationId: string;
	status: TaxProfileStatus | null;
	formKind: TaxFormKind | null;
	expiresAt: Date | null;
	postedMicroUsd: bigint;
}

export interface TaxGateResult<Charge extends PostableCharge> {
	eligible: Charge[];
	held: ReadonlySet<string>;
}

export function utcYear(at: Date): number {
	return at.getUTCFullYear();
}

export function utcYearRange(year: number): { start: Date; end: Date } {
	return {
		start: new Date(Date.UTC(year, 0, 1)),
		end: new Date(Date.UTC(year + 1, 0, 1)),
	};
}

export function formExpiry(kind: TaxFormKind, signedAt: Date): Date | null {
	return kind === TaxFormKind.W9
		? null
		: utcYearRange(utcYear(signedAt) + W8_VALIDITY_YEARS).end;
}

export function formClears(
	standing: Pick<TaxStanding, 'status' | 'formKind' | 'expiresAt'>,
	now: Date
): boolean {
	if (standing.status !== TaxProfileStatus.SUBMITTED || !standing.formKind) {
		return false;
	}
	return standing.expiresAt === null || standing.expiresAt > now;
}

export function postingAllowance(
	standing: TaxStanding,
	now: Date
): bigint | null {
	if (formClears(standing, now)) return null;
	return maxBigInt(
		0n,
		TAX_REPORTING_THRESHOLD_MICRO_USD -
			TAX_HOLD_MARGIN_MICRO_USD -
			standing.postedMicroUsd
	);
}

export function formRequestDue(standing: TaxStanding): boolean {
	return standing.postedMicroUsd >= TAX_FORM_REQUEST_MICRO_USD;
}

export function taxFormRequired(standing: TaxStanding, now: Date): boolean {
	if (formClears(standing, now)) return false;
	return (
		(standing.status !== null &&
			STATUSES_NEEDING_A_FORM.has(standing.status)) ||
		formRequestDue(standing)
	);
}

export function applyTaxAllowances<Charge extends PostableCharge>(
	charges: readonly Charge[],
	allowances: ReadonlyMap<string, bigint | null>
): TaxGateResult<Charge> {
	const remaining = new Map(allowances);
	const eligible: Charge[] = [];
	const held = new Set<string>();
	for (const charge of charges) {
		const left = remaining.get(charge.hostOrganizationId) ?? null;
		if (left === null) {
			eligible.push(charge);
			continue;
		}
		const postable = postableMicroUsd(charge);
		if (left <= 0n) {
			held.add(charge.id);
			continue;
		}
		if (postable <= left) {
			eligible.push(charge);
			remaining.set(charge.hostOrganizationId, left - postable);
			continue;
		}
		eligible.push({
			...charge,
			collectedMicroUsd:
				charge.postedMicroUsd + left + charge.supplyReleasedMicroUsd,
		});
		held.add(charge.id);
		remaining.set(charge.hostOrganizationId, 0n);
	}
	return { eligible, held };
}
