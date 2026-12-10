/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ABUSE_INTAKE_LIMITS } from '@snapflow/schemas/abuse/constants/abuse-intake.constants';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import {
	ABUSE_REPORT_DECISIONS,
	DMCA_RESTORATION,
} from '../constants/abuse-report.constants';
import type { AbuseCaseActionRecord } from '../entities/abuse-case-action.entity';
import type { AbuseEvidence } from '../entities/abuse-evidence.entity';
import type { AbuseReport } from '../entities/abuse-report.entity';
import { abuseCaseActionSchema } from '../enums/abuse-case-action.enum';
import { abuseEvidenceKindSchema } from '../enums/abuse-evidence-kind.enum';
import { abuseReportCategorySchema } from '../enums/abuse-report-category.enum';
import { abuseReportStatusSchema } from '../enums/abuse-report-status.enum';
import { abuseReporterTypeSchema } from '../enums/abuse-reporter-type.enum';
import { ispComplaintOutcomeSchema } from '../enums/isp-complaint-outcome.enum';
import type { AbuseEvidencePayload } from '../utils/abuse-evidence.util';
import {
	counterNoticeForwardDueAt,
	counterNoticeForwardedLate,
} from '../utils/dmca-restoration.util';
import { abuseCaseSchema } from './abuse-case.dto';
import {
	dmcaCounterNoticeSchema,
	dmcaNoticeSchema,
	ispComplaintDetailsSchema,
} from './abuse-report-intake.dto';

const abuseReportFields = z.object({
	id: z.uuid(),
	reporterType: abuseReporterTypeSchema,
	category: abuseReportCategorySchema,
	status: abuseReportStatusSchema,
	url: z.string().nullable(),
	hostname: z.string().nullable(),
	description: z.string().nullable(),
	reporterName: z.string().nullable(),
	reporterEmail: z.string().nullable(),
	dmca: dmcaNoticeSchema.nullable(),
	ispComplaint: ispComplaintDetailsSchema.nullable(),
	ispOutcome: ispComplaintOutcomeSchema.nullable(),
	restricted: z
		.boolean()
		.meta({ description: 'CSAM-related; evidence is access-restricted' }),
	withheld: z.boolean().meta({
		description:
			'The report is restricted and its URL, hostname, description and appeal are withheld from this viewer',
	}),
	abuseCaseId: z.uuid().nullable(),
	sandboxId: z.string().nullable(),
	organizationId: z.uuid().nullable(),
	machineId: z.uuid().nullable(),
	dueAt: z.iso.datetime(),
	acknowledgedAt: nullableTimestamp,
	decidedAt: nullableTimestamp,
	decisionNote: z.string().nullable(),
	appealText: z.string().nullable(),
	appealedAt: nullableTimestamp,
	counterNotice: dmcaCounterNoticeSchema.nullable(),
	counterNoticeReceivedAt: nullableTimestamp,
	counterNoticeForwardedAt: nullableTimestamp.meta({
		description:
			'When the complainant was sent a copy of the counter-notice (17 USC 512(g)(2)(B)); restoration is scheduled from it',
	}),
	counterNoticeForwardDueAt: nullableTimestamp.meta({
		description: `When the complainant copy is due, ${DMCA_RESTORATION.forwardWithinBusinessDays} business day after the counter-notice`,
	}),
	counterNoticeForwardedLate: z.boolean().meta({
		description: `Whether the complainant copy went out so late that restoration falls after ${DMCA_RESTORATION.maximumBusinessDays} business days from the counter-notice`,
	}),
	restoreAfter: nullableTimestamp.meta({
		description: `Earliest restoration time, ${DMCA_RESTORATION.minimumBusinessDays} business days after both the counter-notice and the complainant copy (17 USC 512(g)(2)(C)); null until the copy is sent`,
	}),
	restoreBy: nullableTimestamp.meta({
		description: `Latest restoration time, ${DMCA_RESTORATION.maximumBusinessDays} business days after the counter-notice, or the same window width after restoreAfter when the copy went out late; null until the copy is sent`,
	}),
	courtActionFiledAt: nullableTimestamp,
	restoredAt: nullableTimestamp,
	createdAt: z.iso.datetime(),
});

export const abuseReportSchema = contract('AbuseReport', abuseReportFields);

export type AbuseReportDto = z.input<typeof abuseReportSchema>;

export function toAbuseReportDto(
	report: AbuseReport,
	restrictedAccess = false
): AbuseReportDto {
	const withheld = report.restricted && !restrictedAccess;
	return {
		id: report.id,
		reporterType: report.reporterType,
		category: report.category,
		status: report.status,
		url: withheld ? null : report.url,
		hostname: withheld ? null : report.hostname,
		description: withheld ? null : report.description,
		reporterName: report.reporterName,
		reporterEmail: report.reporterEmail,
		dmca: report.dmca,
		ispComplaint: report.ispComplaint,
		ispOutcome: report.ispOutcome,
		restricted: report.restricted,
		withheld,
		abuseCaseId: report.abuseCaseId,
		sandboxId: report.sandboxId,
		organizationId: report.organizationId,
		machineId: report.machineId,
		dueAt: report.dueAt.toISOString(),
		acknowledgedAt: toIsoStringOrNull(report.acknowledgedAt),
		decidedAt: toIsoStringOrNull(report.decidedAt),
		decisionNote: report.decisionNote,
		appealText: withheld ? null : report.appealText,
		appealedAt: toIsoStringOrNull(report.appealedAt),
		counterNotice: report.counterNotice,
		counterNoticeReceivedAt: toIsoStringOrNull(report.counterNoticeReceivedAt),
		counterNoticeForwardedAt: toIsoStringOrNull(
			report.counterNoticeForwardedAt
		),
		counterNoticeForwardDueAt: report.counterNoticeReceivedAt
			? counterNoticeForwardDueAt(report.counterNoticeReceivedAt).toISOString()
			: null,
		counterNoticeForwardedLate: counterNoticeForwardedLate(report),
		restoreAfter: toIsoStringOrNull(report.restoreAfter),
		restoreBy: toIsoStringOrNull(report.restoreBy),
		courtActionFiledAt: toIsoStringOrNull(report.courtActionFiledAt),
		restoredAt: toIsoStringOrNull(report.restoredAt),
		createdAt: report.createdAt.toISOString(),
	};
}

export const ispComplaintSchema = contract(
	'IspComplaint',
	abuseReportFields.pick({
		id: true,
		status: true,
		description: true,
		ispComplaint: true,
		ispOutcome: true,
		createdAt: true,
	})
);

export type IspComplaintDto = z.input<typeof ispComplaintSchema>;

export function toIspComplaintDto(report: AbuseReport): IspComplaintDto {
	const { id, status, description, ispComplaint, ispOutcome, createdAt } =
		toAbuseReportDto(report);
	return { id, status, description, ispComplaint, ispOutcome, createdAt };
}

const abuseEvidenceSchema = contract(
	'AbuseEvidence',
	z.object({
		id: z.uuid(),
		kind: abuseEvidenceKindSchema,
		restricted: z.boolean(),
		payload: z.record(z.string(), z.unknown()).nullable().meta({
			description:
				'The preserved record; null when it is withheld from this viewer or superseded by a newer record of the same kind',
		}),
		withheld: z.boolean().meta({
			description:
				'The record is restricted and withheld from this viewer, who can see only that it exists',
		}),
		superseded: z.boolean().meta({
			description:
				'A newer record of the same kind holds the current state, so this one is listed without its payload',
		}),
		retainUntil: z.iso.datetime(),
		createdAt: z.iso.datetime(),
	})
);

type AbuseEvidenceDto = z.input<typeof abuseEvidenceSchema>;

export function toAbuseEvidenceDto(
	evidence: Pick<
		AbuseEvidence,
		'id' | 'kind' | 'restricted' | 'retainUntil' | 'createdAt'
	>,
	payload: AbuseEvidencePayload | undefined,
	restrictedAccess: boolean
): AbuseEvidenceDto {
	const withheld = evidence.restricted && !restrictedAccess;
	const superseded = !withheld && payload === undefined;
	return {
		id: evidence.id,
		kind: evidence.kind,
		restricted: evidence.restricted,
		payload: withheld ? null : (payload ?? null),
		withheld,
		superseded,
		retainUntil: evidence.retainUntil.toISOString(),
		createdAt: evidence.createdAt.toISOString(),
	};
}

export const abuseCaseActionRecordFields = z.object({
	action: abuseCaseActionSchema,
	actorId: z.uuid().nullable(),
	note: z.string().nullable(),
	createdAt: z.iso.datetime(),
});

const abuseCaseActionRecordSchema = contract(
	'AbuseCaseActionRecord',
	abuseCaseActionRecordFields
);

type AbuseCaseActionRecordDto = z.input<typeof abuseCaseActionRecordSchema>;

export function toAbuseCaseActionRecordDto(
	record: AbuseCaseActionRecord
): AbuseCaseActionRecordDto {
	return {
		action: record.action,
		actorId: record.actorId,
		note: record.note,
		createdAt: record.createdAt.toISOString(),
	};
}

export const abuseReportDetailSchema = contract(
	'AbuseReportDetail',
	z.object({
		report: abuseReportSchema,
		abuseCase: abuseCaseSchema.nullable(),
		evidence: z.array(abuseEvidenceSchema),
		actions: z.array(abuseCaseActionRecordSchema),
	})
);

export type AbuseReportDetailDto = z.input<typeof abuseReportDetailSchema>;

export const abuseReportPageSchema = cursorPage(
	'AbuseReportPage',
	abuseReportSchema
);

export type AbuseReportPageDto = z.input<typeof abuseReportPageSchema>;

export const abuseReportListQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	status: abuseReportStatusSchema
		.optional()
		.meta({ description: 'Only reports in this status' }),
});

export type AbuseReportListQueryDto = z.output<
	typeof abuseReportListQuerySchema
>;

const optionalNote = (description: string) =>
	z
		.string()
		.max(ABUSE_INTAKE_LIMITS.maximumTextLength)
		.optional()
		.meta({ description });

export const decideAbuseReportSchema = contract(
	'DecideAbuseReport',
	z.strictObject({
		decision: z.enum(ABUSE_REPORT_DECISIONS),
		note: optionalNote('Internal note on the decision'),
	})
);

export type DecideAbuseReportDto = z.output<typeof decideAbuseReportSchema>;

export const applyAbuseCaseActionSchema = contract(
	'ApplyAbuseCaseAction',
	z.strictObject({
		action: abuseCaseActionSchema,
		note: optionalNote('Why the step is taken'),
	})
);

export type ApplyAbuseCaseActionDto = z.output<
	typeof applyAbuseCaseActionSchema
>;
