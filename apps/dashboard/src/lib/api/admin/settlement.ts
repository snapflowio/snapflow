/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AcknowledgeSettlementAlert,
	type AdminListSettlementAlertsData,
	adminAcknowledgeSettlementAlert,
	adminWithdrawSettlementMargin,
	type CollectionRunStatus,
	type EarningsPostingStatus,
} from '@snapflow/api-client';
import {
	adminGetSettlementMarginOptions,
	adminGetSettlementMarginQueryKey,
	adminListCollectionRunsInfiniteOptions,
	adminListCustomerRefundsQueryKey,
	adminListEarningsPostingsInfiniteOptions,
	adminListEarningsReductionsQueryKey,
	adminListSanctionsCasesQueryKey,
	adminListSettlementAlertsInfiniteOptions,
	adminListSettlementAlertsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';
import {
	confirmedOrSent,
	type EscrowFunderSource,
	sentReceipt,
} from '#lib/api/settlement/escrow-writes.ts';
import { executeSafeBatch } from '#lib/api/settlement/safe-batch.ts';
import {
	walletFailure,
	walletMutationFn,
} from '#lib/integrations/wallet/wallet-error.ts';

const SETTLEMENT_LOG_PAGE_SIZE = 100;

export const ADMIN_MONEY_KEYS = [
	operationQueryKey(adminGetSettlementMarginQueryKey()),
	operationQueryKey(adminListCustomerRefundsQueryKey()),
	operationQueryKey(adminListEarningsReductionsQueryKey()),
	operationQueryKey(adminListSanctionsCasesQueryKey()),
];

function statusFilter<Status>(statuses: readonly Status[]) {
	return statuses.length > 0 ? [...statuses] : undefined;
}

export function adminCollectionRunsInfiniteQueryOptions(
	statuses: readonly CollectionRunStatus[]
) {
	return adminListCollectionRunsInfiniteOptions({
		query: {
			limit: SETTLEMENT_LOG_PAGE_SIZE,
			statuses: statusFilter(statuses),
		},
	});
}

export function adminEarningsPostingsInfiniteQueryOptions(
	statuses: readonly EarningsPostingStatus[]
) {
	return adminListEarningsPostingsInfiniteOptions({
		query: {
			limit: SETTLEMENT_LOG_PAGE_SIZE,
			statuses: statusFilter(statuses),
		},
	});
}

export function adminSettlementMarginQueryOptions() {
	return adminGetSettlementMarginOptions();
}

interface MarginWithdrawal {
	amountMicroUsd: string | undefined;
	funder: EscrowFunderSource;
}

async function marginWithdrawalBatch(amountMicroUsd: string | undefined) {
	return (await adminWithdrawSettlementMargin({ body: { amountMicroUsd } }))
		.data;
}

export function prepareMarginWithdrawalMutationOptions() {
	return appMutationOptions({
		mutationFn: marginWithdrawalBatch,
		meta: {
			success: 'Safe file downloaded',
			failure: 'Could not prepare the withdrawal',
			invalidates: ADMIN_MONEY_KEYS,
		},
	});
}

export function withdrawMarginMutationOptions() {
	return appMutationOptions({
		mutationFn: walletMutationFn(
			async ({ amountMicroUsd, funder }: MarginWithdrawal) => {
				const clients = await funder();
				const batch = await marginWithdrawalBatch(amountMicroUsd);
				return sentReceipt(() => executeSafeBatch(clients, batch));
			}
		),
		meta: {
			success: confirmedOrSent('Fees moved to the treasury Safe'),
			failure: walletFailure('Could not withdraw the fees'),
			invalidates: ADMIN_MONEY_KEYS,
		},
	});
}

interface AcknowledgeAlertInput {
	alertId: string;
	body: AcknowledgeSettlementAlert;
}

export function adminAlertsInfiniteQueryOptions(
	query: NonNullable<AdminListSettlementAlertsData['query']>
) {
	return adminListSettlementAlertsInfiniteOptions({ query });
}

export function acknowledgeAlertMutationOptions() {
	return appMutationOptions({
		mutationFn: async ({ alertId, body }: AcknowledgeAlertInput) =>
			(await adminAcknowledgeSettlementAlert({ path: { alertId }, body })).data,
		meta: {
			success: 'Alert acknowledged',
			failure: 'Failed to acknowledge the alert',
			invalidates: [operationQueryKey(adminListSettlementAlertsQueryKey())],
		},
	});
}
