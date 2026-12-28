/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ABUSE_INTAKE_LIMITS } from '@snapflow/schemas/abuse/constants/abuse-intake.constants';
import { abuseReportCategorySchema } from '@snapflow/schemas/abuse/fields/abuse-report-category.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { workloadOwnerKindSchema } from '../../workload/enums/workload-owner-kind.enum';
import { REPEAT_INFRINGER_POLICY } from '../constants/abuse.constants';
import type { AbuseCase } from '../entities/abuse-case.entity';
import { abuseCaseActionSchema } from '../enums/abuse-case-action.enum';
import { abuseCaseStatusSchema } from '../enums/abuse-case-status.enum';
import { abuseProposalDecisionSchema } from '../enums/abuse-proposal-decision.enum';
import { AbuseSignalKind } from '../enums/abuse-signal-kind.enum';
import type { AbuseFindings } from '../types/abuse-finding.types';
import { abuseAppealRecordSchema } from './abuse-appeal-record.dto';
import { machineAbuseFindingSchema } from './machine-abuse-report.dto';

export const abuseFindingSchema = contract(
	'AbuseFinding',
	z.object({
		...machineAbuseFindingSchema.shape,
		activeSince: z.iso.datetime().meta({
			description: 'Since when the signal is seen without a longer break',
		}),
		lastSeenAt: z.iso.datetime(),
	})
);

type AbuseFindingDto = z.input<typeof abuseFindingSchema>;

export function toAbuseFindingDtos(findings: AbuseFindings): AbuseFindingDto[] {
	return Object.values(AbuseSignalKind).flatMap((kind) => {
		const finding = findings[kind];
		return finding ? [{ kind, ...finding }] : [];
	});
}

export const abuseCaseSchema = contract(
	'AbuseCase',
	z.object({
		id: z.uuid(),
		ownerKind: workloadOwnerKindSchema,
		ownerId: z.uuid().meta({
			description:
				'The sandbox, service or preview the case acts on; its measures cover every running copy and later deployments',
		}),
		sandboxId: z
			.uuid()
			.meta({ description: 'The workload that was last reported' }),
		organizationId: z.uuid(),
		machineId: z.uuid().nullable(),
		status: abuseCaseStatusSchema,
		findings: z.array(abuseFindingSchema),
		firstSeenAt: z.iso.datetime(),
		lastSeenAt: z.iso.datetime(),
		throttledAt: nullableTimestamp,
		notifiedAt: nullableTimestamp,
		suspendedAt: nullableTimestamp,
		resolvedAt: nullableTimestamp,
		resolvedBy: z.uuid().nullable(),
		manual: z.boolean().meta({
			description:
				'Opened or acted on by a person; never released automatically',
		}),
		previewDisabledAt: nullableTimestamp,
		capsTightenedAt: nullableTimestamp,
		egressBlockedAt: nullableTimestamp,
		pausedAt: nullableTimestamp,
		terminatedAt: nullableTimestamp,
		organizationSuspendedAt: nullableTimestamp,
		referredAt: nullableTimestamp,
		proposedAction: abuseCaseActionSchema.nullable().meta({
			description:
				'The step automation proposed and a person must confirm or reject',
		}),
		proposedAt: nullableTimestamp,
		reviewedBy: z.uuid().nullable(),
		reviewedAt: nullableTimestamp,
		ncmecReportId: z.string().nullable().meta({
			description: 'The NCMEC CyberTipline report ID for a CSAM case',
		}),
		ncmecReportedAt: nullableTimestamp,
	})
);

export type AbuseCaseDto = z.input<typeof abuseCaseSchema>;

export function toAbuseCaseDto(abuseCase: AbuseCase): AbuseCaseDto {
	return {
		id: abuseCase.id,
		ownerKind: abuseCase.ownerKind,
		ownerId: abuseCase.ownerId,
		sandboxId: abuseCase.workloadId,
		organizationId: abuseCase.organizationId,
		machineId: abuseCase.machineId,
		status: abuseCase.status,
		findings: toAbuseFindingDtos(abuseCase.findings),
		firstSeenAt: abuseCase.firstSeenAt.toISOString(),
		lastSeenAt: abuseCase.lastSeenAt.toISOString(),
		throttledAt: toIsoStringOrNull(abuseCase.throttledAt),
		notifiedAt: toIsoStringOrNull(abuseCase.notifiedAt),
		suspendedAt: toIsoStringOrNull(abuseCase.suspendedAt),
		resolvedAt: toIsoStringOrNull(abuseCase.resolvedAt),
		resolvedBy: abuseCase.resolvedBy,
		manual: abuseCase.manual,
		previewDisabledAt: toIsoStringOrNull(abuseCase.previewDisabledAt),
		capsTightenedAt: toIsoStringOrNull(abuseCase.capsTightenedAt),
		egressBlockedAt: toIsoStringOrNull(abuseCase.egressBlockedAt),
		pausedAt: toIsoStringOrNull(abuseCase.pausedAt),
		terminatedAt: toIsoStringOrNull(abuseCase.terminatedAt),
		organizationSuspendedAt: toIsoStringOrNull(
			abuseCase.organizationSuspendedAt
		),
		referredAt: toIsoStringOrNull(abuseCase.referredAt),
		proposedAction: abuseCase.proposedAction,
		proposedAt: toIsoStringOrNull(abuseCase.proposedAt),
		reviewedBy: abuseCase.reviewedBy,
		reviewedAt: toIsoStringOrNull(abuseCase.reviewedAt),
		ncmecReportId: abuseCase.ncmecReportId,
		ncmecReportedAt: toIsoStringOrNull(abuseCase.ncmecReportedAt),
	};
}

export const abuseCaseListItemSchema = contract(
	'AbuseCaseListItem',
	abuseCaseSchema.extend({
		appealPendingSince: nullableTimestamp.meta({
			description: 'When the open appeal on the case was filed',
		}),
	})
);

export type AbuseCaseListItemDto = z.input<typeof abuseCaseListItemSchema>;

export const abuseCasePageSchema = cursorPage(
	'AbuseCasePage',
	abuseCaseListItemSchema
);

export type AbuseCasePageDto = z.input<typeof abuseCasePageSchema>;

export const abuseCaseListQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	status: abuseCaseStatusSchema
		.optional()
		.meta({ description: 'Only cases in this status' }),
});

export type AbuseCaseListQueryDto = z.output<typeof abuseCaseListQuerySchema>;

export const adminAbuseCaseDetailSchema = contract(
	'AdminAbuseCaseDetail',
	z.object({
		abuseCase: abuseCaseSchema,
		categories: z.array(abuseReportCategorySchema).meta({
			description: 'Categories of the reports linked to the case',
		}),
		repeatInfringer: z.object({
			upheldCopyrightNotices: z.int().meta({
				description: `Upheld DMCA notices against the organization in the last ${REPEAT_INFRINGER_POLICY.windowMonths} months, not counting restored material or granted appeals`,
			}),
			threshold: z.int(),
			flagged: z.boolean(),
		}),
		evidenceRetainUntil: nullableTimestamp.meta({
			description: 'When the last preserved evidence of the case expires',
		}),
		appeals: z.array(abuseAppealRecordSchema),
	})
);

export type AdminAbuseCaseDetailDto = z.input<
	typeof adminAbuseCaseDetailSchema
>;

const optionalCaseNote = z
	.string()
	.max(ABUSE_INTAKE_LIMITS.maximumTextLength)
	.optional()
	.meta({ description: 'Recorded in the case history and audit log' });

export const reviewAbuseProposalSchema = contract(
	'ReviewAbuseProposal',
	z.strictObject({
		decision: abuseProposalDecisionSchema,
		note: optionalCaseNote,
	})
);

export type ReviewAbuseProposalDto = z.output<typeof reviewAbuseProposalSchema>;

export const recordNcmecReportSchema = contract(
	'RecordNcmecReport',
	z.strictObject({
		reportId: z
			.string()
			.trim()
			.min(1)
			.max(ABUSE_INTAKE_LIMITS.maximumNcmecReportIdLength),
		reportedAt: z.iso.datetime(),
	})
);

export type RecordNcmecReportDto = z.output<typeof recordNcmecReportSchema>;
