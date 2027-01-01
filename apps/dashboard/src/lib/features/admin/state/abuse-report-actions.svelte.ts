/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	AbuseCase,
	AbuseCaseAction,
	AbuseReportDetail,
} from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import {
	type AbuseReportDecisionInput,
	applyAbuseCaseActionMutationOptions,
	decideAbuseReportMutationOptions,
	recordAbuseCourtActionMutationOptions,
	recordCounterNoticeForwardedMutationOptions,
} from '#lib/api/admin/abuse-reports.ts';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import AbuseCaseActionModal from '#lib/features/admin/components/abuse/abuse-case-action-modal.svelte';
import AbuseReportDecisionModal from '#lib/features/admin/components/abuse/abuse-report-decision-modal.svelte';
import {
	ABUSE_CASE_ACTION_ICON,
	ABUSE_CASE_ACTION_LABEL,
	ABUSE_CASE_ACTIONS,
	canRecordCounterNoticeForwarded,
	canRecordCourtAction,
	caseActionAppliedAt,
	isDecidedReport,
	isOpenAbuseCase,
} from '#lib/features/admin/lib/lists/abuse-reports-list.ts';
import Gavel from '~icons/keyline-icons/gavel-two-tone';
import MailCheck from '~icons/keyline-icons/mail-check-two-tone';
import Scale from '~icons/keyline-icons/scale-two-tone';

export interface PendingCaseAction {
	abuseCase: AbuseCase;
	action: AbuseCaseAction;
}

type ReportRecord = 'court' | 'forwarded';

const RECORD_CONFIRM: Record<
	ReportRecord,
	{ title: string; text: string; confirmLabel: string }
> = {
	court: {
		title: 'Record court action',
		text: 'The material will stay down and the restore clock stops. This cannot be undone.',
		confirmLabel: 'Record court action',
	},
	forwarded: {
		title: 'Record complainant copy sent',
		text: 'This starts the counter-notice restore clock. This cannot be undone.',
		confirmLabel: 'Record copy sent',
	},
};

function createDecideMutation(reportId: () => string) {
	return createMutation(() => decideAbuseReportMutationOptions(reportId()));
}

function createActionMutation(reportId: () => string) {
	return createMutation(() => applyAbuseCaseActionMutationOptions(reportId()));
}

function createCourtActionMutation(reportId: () => string) {
	return createMutation(() =>
		recordAbuseCourtActionMutationOptions(reportId())
	);
}

function createForwardedMutation(reportId: () => string) {
	return createMutation(() =>
		recordCounterNoticeForwardedMutationOptions(reportId())
	);
}

export class AbuseReportActions {
	readonly decideMutation: ReturnType<typeof createDecideMutation>;
	readonly actionMutation: ReturnType<typeof createActionMutation>;
	readonly courtActionMutation: ReturnType<typeof createCourtActionMutation>;
	readonly forwardedMutation: ReturnType<typeof createForwardedMutation>;

	constructor(reportId: () => string) {
		this.decideMutation = createDecideMutation(reportId);
		this.actionMutation = createActionMutation(reportId);
		this.courtActionMutation = createCourtActionMutation(reportId);
		this.forwardedMutation = createForwardedMutation(reportId);
	}

	ladderActions = (detail: AbuseReportDetail): ResourceRowAction[] => {
		const abuseCase = detail.abuseCase;
		if (!abuseCase || !isOpenAbuseCase(abuseCase)) return [];
		return ABUSE_CASE_ACTIONS.filter(
			(action) => caseActionAppliedAt(abuseCase, action) === null
		).map((action) => ({
			icon: ABUSE_CASE_ACTION_ICON[action],
			label: ABUSE_CASE_ACTION_LABEL[action],
			onSelect: () => this.#openAction({ abuseCase, action }),
		}));
	};

	headerActions = (detail: AbuseReportDetail): HeaderAction[] => [
		{
			id: 'decide',
			label: 'Record decision',
			kind: 'primary',
			icon: Gavel,
			onSelect: this.#openDecision,
			visible: !isDecidedReport(detail.report),
		},
		{
			id: 'counter-notice-forwarded',
			label: 'Record complainant copy sent',
			kind: 'secondary',
			icon: MailCheck,
			pending: this.forwardedMutation.isPending,
			onSelect: () =>
				this.#confirmRecord('forwarded', () =>
					this.forwardedMutation.mutateAsync()
				),
			visible: canRecordCounterNoticeForwarded(detail.report),
		},
		{
			id: 'court-action',
			label: 'Record court action',
			kind: 'secondary',
			icon: Scale,
			pending: this.courtActionMutation.isPending,
			onSelect: () =>
				this.#confirmRecord('court', () =>
					this.courtActionMutation.mutateAsync()
				),
			visible: canRecordCourtAction(detail.report),
		},
	];

	#openDecision = (): void => {
		void modals.open(
			AbuseReportDecisionModal,
			{
				onDecide: (body: AbuseReportDecisionInput['body']) =>
					this.decideMutation.mutateAsync(body),
			},
			{ size: ModalSize.Lg }
		);
	};

	#openAction(pending: PendingCaseAction): void {
		void modals.open(AbuseCaseActionModal, {
			pendingAction: pending,
			onApply: (note: string | undefined) =>
				this.actionMutation.mutateAsync({
					path: { caseId: pending.abuseCase.id },
					body: { action: pending.action, note },
				}),
		});
	}

	#confirmRecord(record: ReportRecord, action: () => Promise<unknown>): void {
		void confirm({
			...RECORD_CONFIRM[record],
			tone: ConfirmTone.Danger,
			action,
		});
	}
}
