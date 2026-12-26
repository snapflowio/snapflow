/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	adminApproveSanctionsList,
	adminClearSanctionsCase,
	adminConfirmSanctionsCase,
	adminDelistSanctionsCase,
	adminDiscardSanctionsBlockedPropertyBatch,
	adminLicenseSanctionsCase,
	adminListSanctionsCases,
	adminRecordSanctionsBlockedPropertyBatch,
	adminRejectSanctionsAppeal,
	adminSanctionsBlockedPropertyRelease,
	adminSanctionsBlockedPropertyTransfer,
	adminSanctionsDepositRelease,
	type DecideSanctionsCase,
	type LicenseSanctionsCase,
	type SanctionsListSource,
} from '@snapflow/api-client';
import {
	adminListOfacReportsQueryKey,
	adminListSanctionsBlockedPropertyBatchesOptions,
	adminListSanctionsBlockedPropertyBatchesQueryKey,
	adminListSanctionsCasesQueryKey,
	adminListSanctionsListsOptions,
	adminListSanctionsListsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { ADMIN_MONEY_KEYS } from '#lib/api/admin/settlement.ts';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';

const SANCTIONS_CASE_PAGE_SIZE = 100;

export const SanctionsCaseDecision = {
	Confirm: 'confirm',
	Clear: 'clear',
	Delist: 'delist',
} as const;

export type SanctionsCaseDecision =
	(typeof SanctionsCaseDecision)[keyof typeof SanctionsCaseDecision];

export const SanctionsSafeBatch = {
	Transfer: 'transfer',
	Release: 'release',
	DepositRelease: 'deposit-release',
} as const;

export type SanctionsSafeBatch =
	(typeof SanctionsSafeBatch)[keyof typeof SanctionsSafeBatch];

const DECIDE = {
	[SanctionsCaseDecision.Confirm]: adminConfirmSanctionsCase,
	[SanctionsCaseDecision.Clear]: adminClearSanctionsCase,
	[SanctionsCaseDecision.Delist]: adminDelistSanctionsCase,
} as const satisfies Record<SanctionsCaseDecision, unknown>;

const BUILD_BATCH = {
	[SanctionsSafeBatch.Transfer]: adminSanctionsBlockedPropertyTransfer,
	[SanctionsSafeBatch.Release]: adminSanctionsBlockedPropertyRelease,
	[SanctionsSafeBatch.DepositRelease]: adminSanctionsDepositRelease,
} as const satisfies Record<SanctionsSafeBatch, unknown>;

export interface SanctionsCaseDecisionInput {
	caseId: string;
	decision: SanctionsCaseDecision;
	body: DecideSanctionsCase;
}

export interface SanctionsCaseLicenceInput {
	caseId: string;
	body: LicenseSanctionsCase;
}

export interface SanctionsSafeBatchInput {
	caseId: string;
	batch: SanctionsSafeBatch;
}

export interface BlockedPropertyBatchRef {
	caseId: string;
	batchId: string;
}

export interface RecordBlockedPropertyBatchInput
	extends BlockedPropertyBatchRef {
	transactionHash: string;
}

const NO_CASE = '';

const CASE_DECISION_KEYS = [
	...ADMIN_MONEY_KEYS,
	adminListOfacReportsQueryKey(),
];

const CASE_PROPERTY_KEYS = [
	...ADMIN_MONEY_KEYS,
	operationQueryKey(
		adminListSanctionsBlockedPropertyBatchesQueryKey({
			path: { caseId: NO_CASE },
		})
	),
	adminListOfacReportsQueryKey(),
];

export function adminAllSanctionsCasesQueryOptions() {
	return allPagesOptions(
		adminListSanctionsCasesQueryKey(),
		async (cursor, signal) =>
			(
				await adminListSanctionsCases({
					query: { cursor, limit: SANCTIONS_CASE_PAGE_SIZE },
					signal,
				})
			).data
	);
}

export function sanctionsBlockedPropertyBatchesQueryOptions(caseId: string) {
	return adminListSanctionsBlockedPropertyBatchesOptions({ path: { caseId } });
}

export function decideSanctionsCaseMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			caseId,
			decision,
			body,
		}: SanctionsCaseDecisionInput) =>
			(await DECIDE[decision]({ path: { caseId }, body })).data,
		meta: {
			success: 'Decision recorded',
			failure: 'Failed to record the decision',
			invalidates: CASE_DECISION_KEYS,
		},
	});
}

export function licenseSanctionsCaseMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ caseId, body }: SanctionsCaseLicenceInput) =>
			(await adminLicenseSanctionsCase({ path: { caseId }, body })).data,
		meta: {
			success: 'Licence recorded',
			failure: 'Failed to record the licence',
			invalidates: CASE_DECISION_KEYS,
		},
	});
}

export function rejectSanctionsAppealMutationOptions() {
	return mutationOptions({
		mutationFn: async (caseId: string) =>
			(await adminRejectSanctionsAppeal({ path: { caseId } })).data,
		meta: {
			success: 'Appeal rejected',
			failure: 'Failed to reject the appeal',
			invalidates: [adminListSanctionsCasesQueryKey()],
		},
	});
}

export function buildSanctionsSafeBatchMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ caseId, batch }: SanctionsSafeBatchInput) =>
			(await BUILD_BATCH[batch]({ path: { caseId } })).data,
		meta: {
			failure: 'Failed to build the Safe batch',
			invalidates: CASE_PROPERTY_KEYS,
		},
	});
}

export function recordBlockedPropertyBatchMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			caseId,
			batchId,
			transactionHash,
		}: RecordBlockedPropertyBatchInput) =>
			(
				await adminRecordSanctionsBlockedPropertyBatch({
					path: { caseId, batchId },
					body: { transactionHash },
				})
			).data,
		meta: {
			success: 'Batch recorded as executed',
			failure: 'Failed to record the batch',
			invalidates: CASE_PROPERTY_KEYS,
		},
	});
}

export function discardBlockedPropertyBatchMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ caseId, batchId }: BlockedPropertyBatchRef) =>
			(
				await adminDiscardSanctionsBlockedPropertyBatch({
					path: { caseId, batchId },
				})
			).data,
		meta: {
			success: 'Batch discarded',
			failure: 'Failed to discard the batch',
			invalidates: CASE_PROPERTY_KEYS,
		},
	});
}

export function adminSanctionsListsQueryOptions() {
	return adminListSanctionsListsOptions();
}

export function approveSanctionsListMutationOptions() {
	return mutationOptions({
		mutationFn: async (source: SanctionsListSource) =>
			(await adminApproveSanctionsList({ path: { source } })).data,
		meta: {
			success: 'List update approved',
			failure: 'Failed to approve the list update',
			invalidates: [adminListSanctionsListsQueryKey()],
		},
	});
}
