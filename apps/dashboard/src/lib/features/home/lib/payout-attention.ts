/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostReduction, HostTaxProfile } from '@snapflow/api-client';
import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { earningsViewHref } from '#lib/features/earnings/lib/earnings-links.ts';
import { EarningsView } from '#lib/features/earnings/lib/earnings-params.ts';
import type { PayoutChange } from '#lib/features/earnings/lib/payout-changes.ts';
import { taxFormNotice } from '#lib/features/tax/lib/tax-profile.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { pluralize } from '#lib/utils/text.ts';
import {
	AttentionArea,
	type AttentionItem,
	AttentionSeverity,
} from './attention-item.ts';

export const PayoutAttentionId = {
	UnapprovedChange: 'payouts-unapproved-change',
	TaxFormRequired: 'payouts-tax-form-required',
	EarningsReduced: 'payouts-earnings-reduced',
} as const;

const UNAPPROVED_COUNTDOWN_SUFFIX = 'left to cancel';

const RECENT_REDUCTION_DAYS = 7;
const RECENT_REDUCTION_MILLISECONDS =
	RECENT_REDUCTION_DAYS * MILLISECONDS_PER_DAY;

export function recentReductionsFrom(now: number): string {
	const since = now - RECENT_REDUCTION_MILLISECONDS;
	return new Date(since - (since % MILLISECONDS_PER_DAY)).toISOString();
}

export interface PayoutAttentionSources {
	taxProfile: HostTaxProfile | undefined;
	reductions: readonly HostReduction[] | undefined;
	payoutChanges: readonly PayoutChange[];
	hosting: boolean;
	now: number;
}

function unapprovedChange(
	changes: readonly PayoutChange[]
): AttentionItem | null {
	const effective = changes.flatMap((change) =>
		change.unapproved ? [Date.parse(change.effectiveAt)] : []
	);
	if (effective.length === 0) return null;
	return {
		id: PayoutAttentionId.UnapprovedChange,
		area: AttentionArea.Payouts,
		severity: AttentionSeverity.Blocking,
		tone: 'error',
		title: 'Unexpected payout change scheduled',
		description: `${pluralize(effective.length, 'machine')} will pay out to an address that is not your payout wallet. Cancel it from the current payout address before it takes effect.`,
		countdown: {
			endsAt: Math.min(...effective),
			suffix: UNAPPROVED_COUNTDOWN_SUFFIX,
		},
		action: { label: 'Review', href: earningsViewHref() },
		global: true,
	};
}

function taxFormRequired(
	profile: HostTaxProfile | undefined,
	hosting: boolean
): AttentionItem | null {
	if (!profile?.formRequired) return null;
	const notice = taxFormNotice(profile.status);
	return {
		id: PayoutAttentionId.TaxFormRequired,
		area: AttentionArea.Payouts,
		severity: AttentionSeverity.Action,
		tone: 'warning',
		title: notice.title,
		description: notice.description,
		action: { label: 'Fill in tax form', href: resolvePath(Path.HOST_TAX) },
		global: hosting,
	};
}

function earningsReduced(
	reductions: readonly HostReduction[] | undefined,
	now: number
): AttentionItem | null {
	const since = now - RECENT_REDUCTION_MILLISECONDS;
	const recent = (reductions ?? []).filter(
		(reduction) => Date.parse(reduction.createdAt) >= since
	);
	if (recent.length === 0) return null;
	return {
		id: PayoutAttentionId.EarningsReduced,
		area: AttentionArea.Payouts,
		severity: AttentionSeverity.Action,
		tone: 'warning',
		title: 'Earnings reduced',
		description: `Snapflow reduced your locked earnings ${pluralize(recent.length, 'time')} in the last ${RECENT_REDUCTION_DAYS} days.`,
		count: recent.length,
		action: {
			label: 'Review',
			href: earningsViewHref(EarningsView.Reductions),
		},
		global: false,
	};
}

export function payoutAttentionItems(
	sources: PayoutAttentionSources
): AttentionItem[] {
	return [
		unapprovedChange(sources.payoutChanges),
		taxFormRequired(sources.taxProfile, sources.hosting),
		earningsReduced(sources.reductions, sources.now),
	].filter((item) => item !== null);
}
