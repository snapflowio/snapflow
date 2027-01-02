/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	AbuseAppealDecision,
	type AbuseAppealRecord,
	type AbuseCase,
	AbuseCaseStatus,
	AbuseProposalDecision,
	AbuseReportCategory,
	type AdminAbuseCaseDetail,
} from '@snapflow/api-client';
import { ABUSE_INTAKE_LIMITS } from '@snapflow/schemas/abuse/constants/abuse-intake.constants';
import * as z from 'zod';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { abuseCaseOwner } from '#lib/features/admin/lib/lists/abuse-cases-list.ts';
import CircleCheck from '~icons/keyline-icons/circle-check-two-tone';
import CircleX from '~icons/keyline-icons/circle-x-two-tone';

export const ABUSE_APPEAL_DECISIONS = Object.values(AbuseAppealDecision);

export const ABUSE_APPEAL_DECISION_LABEL = {
	[AbuseAppealDecision.Granted]: 'Grant appeal',
	[AbuseAppealDecision.Rejected]: 'Reject appeal',
} as const satisfies Record<AbuseAppealDecision, string>;

export const ABUSE_APPEAL_DECISION_DESCRIPTION = {
	[AbuseAppealDecision.Granted]:
		'Lift every measure and resolve the case. The organization is told.',
	[AbuseAppealDecision.Rejected]:
		'Keep the measures in place. The reason is shown on the case page.',
} as const satisfies Record<AbuseAppealDecision, string>;

export const ABUSE_APPEAL_DECISION_ICON = {
	[AbuseAppealDecision.Granted]: CircleCheck,
	[AbuseAppealDecision.Rejected]: CircleX,
} as const satisfies Record<AbuseAppealDecision, IconComponent>;

export const ABUSE_APPEAL_OUTCOME_LABEL = {
	[AbuseAppealDecision.Granted]: 'Granted',
	[AbuseAppealDecision.Rejected]: 'Rejected',
} as const satisfies Record<AbuseAppealDecision, string>;

export const CSAM_RESPONSE_STEPS = [
	'Take the material down and keep it offline.',
	'Report it to the NCMEC CyberTipline the same day.',
	'Record the report here so the evidence is preserved.',
] as const;

const PROPOSAL_REVIEW_COPY = {
	[AbuseProposalDecision.Confirmed]: {
		title: 'Suspend organization',
		lead: 'Suspend the organization of ',
		effect:
			'Every workload of the organization stops and its members lose access.',
		confirmLabel: 'Suspend organization',
	},
	[AbuseProposalDecision.Rejected]: {
		title: 'Reject suspension',
		lead: 'Keep the organization of ',
		effect: 'The workload stays stopped until its organization releases it.',
		confirmLabel: 'Reject suspension',
	},
} as const satisfies Record<
	AbuseProposalDecision,
	{ title: string; lead: string; effect: string; confirmLabel: string }
>;

export function proposalReviewCopy(
	abuseCase: AbuseCase,
	decision: AbuseProposalDecision
): ConfirmCopy {
	const copy = PROPOSAL_REVIEW_COPY[decision];
	return {
		title: copy.title,
		text: [
			copy.lead,
			{ text: abuseCaseOwner(abuseCase), bold: true },
			'? ',
			{
				text: copy.effect,
				error: decision === AbuseProposalDecision.Confirmed,
			},
		],
		confirmLabel: copy.confirmLabel,
	};
}

export function terminateRepeatInfringerCopy(
	detail: AdminAbuseCaseDetail
): ConfirmCopy {
	return {
		title: 'Terminate repeat infringer',
		text: [
			'Terminate the account of organization ',
			{ text: detail.abuseCase.organizationId, bold: true },
			` after ${detail.repeatInfringer.upheldCopyrightNotices} upheld copyright notices? `,
			{
				text: 'The organization is suspended until a person lifts it.',
				error: true,
			},
		],
		confirmLabel: 'Terminate',
	};
}

export function hasPendingProposal(abuseCase: AbuseCase): boolean {
	return abuseCase.status === AbuseCaseStatus.SuspensionProposed;
}

export function isCsamCase(detail: AdminAbuseCaseDetail): boolean {
	return detail.categories.includes(AbuseReportCategory.Csam);
}

export function isOpenAppeal(appeal: AbuseAppealRecord): boolean {
	return appeal.decidedAt === null;
}

export const appealDecisionReasonSchema = z
	.string()
	.trim()
	.min(1, 'Explain the decision to the organization.')
	.max(ABUSE_INTAKE_LIMITS.maximumTextLength);

export const ncmecReportSchema = z.object({
	reportId: z
		.string()
		.trim()
		.min(1, 'Enter the CyberTipline report ID.')
		.max(ABUSE_INTAKE_LIMITS.maximumNcmecReportIdLength),
	reportedAt: z
		.string()
		.refine(
			(value) => !Number.isNaN(Date.parse(value)),
			'Enter when the report was filed.'
		)
		.transform((value) => new Date(value).toISOString()),
});

export type NcmecReportValues = z.input<typeof ncmecReportSchema>;

export const EMPTY_NCMEC_REPORT: NcmecReportValues = {
	reportId: '',
	reportedAt: '',
};
