/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AbuseAppealRecord,
	type AbuseCase,
	AbuseProposalDecision,
	type AdminAbuseCaseDetail,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	type AbuseAppealDecisionInput,
	adminAbuseCaseQueryOptions,
	decideAbuseAppealMutationOptions,
	type NcmecReportInput,
	recordNcmecReportMutationOptions,
	reviewAbuseProposalMutationOptions,
	terminateRepeatInfringerMutationOptions,
} from '#lib/api/admin/abuse-cases.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import AbuseAppealDecisionModal from '#lib/features/admin/components/abuse/abuse-appeal-decision-modal.svelte';
import AbuseNcmecReportModal from '#lib/features/admin/components/abuse/abuse-ncmec-report-modal.svelte';
import {
	proposalReviewCopy,
	terminateRepeatInfringerCopy,
} from '#lib/features/admin/lib/abuse-case-review.ts';

export class AbuseCaseReview {
	readonly detailQuery;
	readonly #review;
	readonly #ncmec;
	readonly #terminate;
	readonly #decide;

	constructor(caseId: () => string) {
		this.detailQuery = createQuery(() => adminAbuseCaseQueryOptions(caseId()));
		this.#review = createMutation(() =>
			reviewAbuseProposalMutationOptions(caseId())
		);
		this.#ncmec = createMutation(() =>
			recordNcmecReportMutationOptions(caseId())
		);
		this.#terminate = createMutation(() =>
			terminateRepeatInfringerMutationOptions(caseId())
		);
		this.#decide = createMutation(() =>
			decideAbuseAppealMutationOptions(caseId())
		);
	}

	confirmProposal = (abuseCase: AbuseCase): void => {
		this.#reviewProposal(abuseCase, AbuseProposalDecision.Confirmed);
	};

	rejectProposal = (abuseCase: AbuseCase): void => {
		this.#reviewProposal(abuseCase, AbuseProposalDecision.Rejected);
	};

	recordNcmecReport = (): void => {
		void modals.open(AbuseNcmecReportModal, {
			onRecord: (body: NcmecReportInput) => this.#ncmec.mutateAsync(body),
		});
	};

	terminateRepeatInfringer = (detail: AdminAbuseCaseDetail): void => {
		void confirm({
			...terminateRepeatInfringerCopy(detail),
			tone: ConfirmTone.Danger,
			action: () => this.#terminate.mutateAsync(),
		});
	};

	decideAppeal = (appeal: AbuseAppealRecord): void => {
		void modals.open(
			AbuseAppealDecisionModal,
			{
				appeal,
				onDecide: (body: AbuseAppealDecisionInput['body']) =>
					this.#decide.mutateAsync({ appealId: appeal.id, body }),
			},
			{ size: ModalSize.Lg }
		);
	};

	#reviewProposal(abuseCase: AbuseCase, decision: AbuseProposalDecision): void {
		void confirm({
			...proposalReviewCopy(abuseCase, decision),
			tone:
				decision === AbuseProposalDecision.Confirmed
					? ConfirmTone.Danger
					: ConfirmTone.Default,
			action: () => this.#review.mutateAsync({ decision }),
		});
	}
}
