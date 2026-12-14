/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type HostEscrowBalance,
	MachinePayoutState,
	PayoutReadiness,
} from '@snapflow/api-client';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import { earningsViewHref } from '#lib/features/earnings/lib/earnings-links.ts';
import { EarningsView } from '#lib/features/earnings/lib/earnings-params.ts';
import { pluralize } from '#lib/utils/text.ts';
import {
	AttentionArea,
	type AttentionItem,
	AttentionSeverity,
} from './attention-item.ts';

export const PayoutAttentionId = {
	UnapprovedChange: 'payouts-unapproved-change',
	Blocked: 'payouts-blocked',
} as const;

const UNAPPROVED_COUNTDOWN_SUFFIX = 'left to cancel';

export interface PayoutAttentionSources {
	balance: HostEscrowBalance | undefined;
	readiness: PayoutReadiness | undefined;
	hosting: boolean;
}

function unapprovedChange(
	balance: HostEscrowBalance | undefined
): AttentionItem | null {
	const effective = (balance?.machines ?? []).flatMap((machine) =>
		machine.payoutState === MachinePayoutState.UnapprovedChange &&
		machine.payoutEffectiveAt
			? [Date.parse(machine.payoutEffectiveAt)]
			: []
	);
	if (effective.length === 0) return null;
	return {
		id: PayoutAttentionId.UnapprovedChange,
		area: AttentionArea.Payouts,
		severity: AttentionSeverity.Blocking,
		tone: 'error',
		title: 'Unexpected payout change scheduled',
		description: `${pluralize(effective.length, 'machine')} will pay out to an address that is not your payout wallet. Cancel it from the current payout wallet before it takes effect.`,
		countdown: {
			endsAt: Math.min(...effective),
			suffix: UNAPPROVED_COUNTDOWN_SUFFIX,
		},
		action: { label: 'Review', href: earningsViewHref(EarningsView.Machines) },
		global: true,
	};
}

function blocked(
	readiness: PayoutReadiness | undefined,
	hosting: boolean
): AttentionItem | null {
	if (readiness !== PayoutReadiness.Blocked) return null;
	return {
		id: PayoutAttentionId.Blocked,
		area: AttentionArea.Payouts,
		severity: AttentionSeverity.Blocking,
		tone: 'error',
		title: 'Payouts blocked',
		description:
			'Your payout wallet failed sanctions screening, so public listings are paused.',
		action: { label: 'Contact support', href: SUPPORT_HREF },
		global: hosting,
	};
}

export function payoutAttentionItems({
	balance,
	readiness,
	hosting,
}: PayoutAttentionSources): AttentionItem[] {
	return [unapprovedChange(balance), blocked(readiness, hosting)].filter(
		(item) => item !== null
	);
}
