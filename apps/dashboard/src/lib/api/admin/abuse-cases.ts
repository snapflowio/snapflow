/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AbuseCase,
	type AdminDecideAbuseAppealData,
	type AdminRecordNcmecReportData,
	type AdminReviewAbuseProposalData,
	adminDecideAbuseAppeal,
	adminListAbuseCases,
	adminRecordNcmecReport,
	adminResolveAbuseCase,
	adminReviewAbuseProposal,
	adminTerminateRepeatInfringer,
} from '@snapflow/api-client';
import {
	adminGetAbuseCaseOptions,
	adminGetAbuseCaseQueryKey,
	adminListAbuseCasesQueryKey,
	adminListAbuseReportsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';

export type AbuseProposalReviewInput = AdminReviewAbuseProposalData['body'];

export type NcmecReportInput = AdminRecordNcmecReportData['body'];

export type AbuseAppealDecisionInput = Pick<
	AdminDecideAbuseAppealData,
	'body'
> & { appealId: string };

function caseInvalidates(caseId: string) {
	return [
		adminListAbuseCasesQueryKey(),
		adminGetAbuseCaseQueryKey({ path: { caseId } }),
		adminListAbuseReportsQueryKey(),
	];
}

export function adminAllAbuseCasesQueryOptions() {
	return allPagesOptions(
		adminListAbuseCasesQueryKey(),
		async (cursor, signal) =>
			(await adminListAbuseCases({ query: { cursor }, signal })).data
	);
}

export function adminAbuseCaseQueryOptions(caseId: string) {
	return adminGetAbuseCaseOptions({ path: { caseId } });
}

export function resolveAbuseCaseMutationOptions() {
	return mutationOptions({
		mutationFn: (abuseCase: AbuseCase) =>
			adminResolveAbuseCase({ path: { caseId: abuseCase.id } }),
		meta: {
			success: 'Abuse case resolved',
			failure: 'Failed to resolve the abuse case',
			invalidates: [adminListAbuseCasesQueryKey()],
		},
	});
}

export function reviewAbuseProposalMutationOptions(caseId: string) {
	return mutationOptions({
		mutationFn: (body: AbuseProposalReviewInput) =>
			adminReviewAbuseProposal({ path: { caseId }, body }),
		meta: {
			success: 'Review recorded',
			failure: 'Failed to record the review',
			invalidates: caseInvalidates(caseId),
		},
	});
}

export function recordNcmecReportMutationOptions(caseId: string) {
	return mutationOptions({
		mutationFn: (body: NcmecReportInput) =>
			adminRecordNcmecReport({ path: { caseId }, body }),
		meta: {
			success: 'NCMEC report recorded; the evidence is kept',
			failure: 'Failed to record the NCMEC report',
			invalidates: caseInvalidates(caseId),
		},
	});
}

export function terminateRepeatInfringerMutationOptions(caseId: string) {
	return mutationOptions({
		mutationFn: () => adminTerminateRepeatInfringer({ path: { caseId } }),
		meta: {
			success: 'Account terminated under the repeat infringer policy',
			failure: 'Failed to terminate the account',
			invalidates: caseInvalidates(caseId),
		},
	});
}

export function decideAbuseAppealMutationOptions(caseId: string) {
	return mutationOptions({
		mutationFn: ({ appealId, body }: AbuseAppealDecisionInput) =>
			adminDecideAbuseAppeal({ path: { caseId, appealId }, body }),
		meta: {
			success: 'Appeal decision recorded',
			failure: 'Failed to record the appeal decision',
			invalidates: caseInvalidates(caseId),
		},
	});
}
