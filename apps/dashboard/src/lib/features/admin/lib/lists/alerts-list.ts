/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type SettlementAlert,
	SettlementAlertKind,
	SettlementAlertState,
} from '@snapflow/api-client';
import * as z from 'zod';
import { adminFilterOptions } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	adminSearchField,
	adminSortFields,
} from '#lib/features/admin/lib/lists/admin-list.ts';

const ALL_ALERTS = 'all';

export const ALERT_KIND_LABEL = {
	[SettlementAlertKind.BillingEvidenceHeld]: 'Billing evidence held',
	[SettlementAlertKind.BillingEvidenceMissing]: 'Billing evidence missing',
	[SettlementAlertKind.ChainIdentityMismatch]: 'Chain identity mismatch',
	[SettlementAlertKind.CollectionDeadlineMissed]: 'Collection deadline missed',
	[SettlementAlertKind.CollectionFailed]: 'Collection failed',
	[SettlementAlertKind.CustodyCheckFailed]: 'Custody check failed',
	[SettlementAlertKind.EarningsReductionShort]: 'Earnings reduction short',
	[SettlementAlertKind.EscrowIndexerFailing]: 'Escrow indexer failing',
	[SettlementAlertKind.EscrowIndexerLagging]: 'Escrow indexer behind',
	[SettlementAlertKind.EscrowInsolvent]: 'Escrow insolvent',
	[SettlementAlertKind.HostFundsShort]: 'Host funds short',
	[SettlementAlertKind.LedgerDrift]: 'Ledger drift',
	[SettlementAlertKind.MachineErasedUnconfirmed]: 'Machine erase unconfirmed',
	[SettlementAlertKind.OfacReportDue]: 'OFAC report due',
	[SettlementAlertKind.PayoutChangeUnapproved]: 'Payout change not approved',
	[SettlementAlertKind.PayoutsInsolvent]: 'Payouts insolvent',
	[SettlementAlertKind.PostingFailed]: 'Earnings posting failed',
	[SettlementAlertKind.PostingLimitReached]: 'Earnings posting limit reached',
	[SettlementAlertKind.ReconciliationFailed]: 'Reconciliation failed',
	[SettlementAlertKind.RefundAwaitingSanctioned]:
		'Refund waits for a sanctioned team',
	[SettlementAlertKind.RefundPaidAfterCancel]: 'Refund paid after cancel',
	[SettlementAlertKind.RefundPaymentUnmatched]: 'Refund payment unmatched',
	[SettlementAlertKind.RefundsDue]: 'Refunds due',
	[SettlementAlertKind.RelayerBalanceLow]: 'Relayer balance low',
	[SettlementAlertKind.RelayerFeeCapReached]: 'Relayer fee cap reached',
	[SettlementAlertKind.RelayerRotatedTransactionStuck]:
		'Old relayer transaction stuck',
	[SettlementAlertKind.RelayerTransactionStalled]:
		'Relayer transaction stalled',
	[SettlementAlertKind.SanctionsAppeal]: 'Sanctions appeal',
	[SettlementAlertKind.SanctionsDelisted]: 'Sanctions entry delisted',
	[SettlementAlertKind.SanctionsDepositsDenied]: 'Deposits denied by sanctions',
	[SettlementAlertKind.SanctionsEnforcementFailed]:
		'Sanctions enforcement failed',
	[SettlementAlertKind.SanctionsListHeld]: 'Sanctions list held',
	[SettlementAlertKind.SanctionsListStale]: 'Sanctions list out of date',
	[SettlementAlertKind.SanctionsMatch]: 'Sanctions match',
	[SettlementAlertKind.SanctionsRescreenFailed]: 'Sanctions rescreen failed',
	[SettlementAlertKind.SanctionsReviewOverdue]: 'Sanctions review overdue',
	[SettlementAlertKind.UncollectedWriteOff]: 'Uncollected usage written off',
} as const satisfies Record<SettlementAlertKind, string>;

export const ALERT_STATE_LABEL = {
	[SettlementAlertState.Firing]: 'Firing',
	[SettlementAlertState.Acknowledged]: 'Acknowledged',
	[SettlementAlertState.Cleared]: 'Cleared',
} as const satisfies Record<SettlementAlertState, string>;

export const ALERT_BADGE_STATE = {
	[SettlementAlertState.Firing]: 'error',
	[SettlementAlertState.Acknowledged]: 'idle',
	[SettlementAlertState.Cleared]: 'resolved',
} as const satisfies Record<SettlementAlertState, string>;

export const ALERT_KIND_OPTIONS = adminFilterOptions(ALERT_KIND_LABEL);
export const ALERT_STATE_OPTIONS = adminFilterOptions(ALERT_STATE_LABEL);

export const ALERT_FILTER_KEYS = ['state', 'kind'] as const;
export const ALERT_CLEARED_FILTERS = { state: ALL_ALERTS } as const;

export const ALERT_EMPTY_MESSAGE = {
	[SettlementAlertState.Firing]: 'No alert is firing',
	[SettlementAlertState.Acknowledged]: 'No alert was acknowledged',
	[SettlementAlertState.Cleared]: 'No alert was cleared',
	[ALL_ALERTS]: 'No alert was raised yet',
} as const;

export const alertsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['raised']),
	state: z
		.enum([...Object.values(SettlementAlertState), ALL_ALERTS])
		.catch(SettlementAlertState.Firing),
	kind: z.enum(SettlementAlertKind).optional().catch(undefined),
});

export type AlertStateFilter = z.infer<typeof alertsSearchSchema>['state'];

export function alertStateQuery(
	state: AlertStateFilter
): SettlementAlertState | undefined {
	return state === ALL_ALERTS ? undefined : state;
}

export function alertStateFromFilter(
	values: readonly SettlementAlertState[]
): AlertStateFilter {
	return values.at(-1) ?? ALL_ALERTS;
}

export function alertAcknowledgeable(alert: SettlementAlert): boolean {
	return alert.state === SettlementAlertState.Firing;
}
