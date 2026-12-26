/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	OFAC_ORS_REFERENCE_MAX_LENGTH,
	OFAC_REPORT_CLOSE_NOTE_MAX_LENGTH,
} from '@snapflow/schemas/billing/constants/compliance-text.constants';
import { pageLimit } from '@snapflow/schemas/common/fields/query.field';
import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../../common/dto/cursor-page.dto';
import { requiredText } from '../../../common/dto/fields/text.field';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import { SANCTIONS_CASE_QUERY } from '../../constants/sanctions.constants';
import type { OfacReport } from '../../entities/sanctions/ofac-report.entity';
import { ofacReportKindSchema } from '../../enums/sanctions/ofac-report-kind.enum';

export const ofacReportSchema = contract(
	'OfacReport',
	z.object({
		id: z.uuid(),
		caseId: z.uuid().nullable(),
		kind: ofacReportKindSchema,
		dueAt: z.iso.datetime(),
		filedAt: nullableTimestamp,
		filedByUserId: z.uuid().nullable(),
		orsReference: z.string().nullable(),
		closedAt: nullableTimestamp.meta({
			description: 'When staff closed the report as not required',
		}),
		closedByUserId: z.uuid().nullable(),
		closedNote: z.string().nullable(),
		payload: z.record(z.string(), z.unknown()).meta({
			description: 'The report fields to copy into the OFAC Reporting System',
		}),
		recordsUntil: nullableTimestamp,
		createdAt: z.iso.datetime(),
	})
);

export type OfacReportDto = z.input<typeof ofacReportSchema>;

export function toOfacReportDto(report: OfacReport): OfacReportDto {
	return {
		id: report.id,
		caseId: report.caseId,
		kind: report.kind,
		dueAt: report.dueAt.toISOString(),
		filedAt: toIsoStringOrNull(report.filedAt),
		filedByUserId: report.filedByUserId,
		orsReference: report.orsReference,
		closedAt: toIsoStringOrNull(report.closedAt),
		closedByUserId: report.closedByUserId,
		closedNote: report.closedNote,
		payload: report.payload,
		recordsUntil: toIsoStringOrNull(report.recordsUntil),
		createdAt: report.createdAt.toISOString(),
	};
}

export const ofacReportPageSchema = cursorPage(
	'OfacReportPage',
	ofacReportSchema
);

export type OfacReportPageDto = z.input<typeof ofacReportPageSchema>;

export const listOfacReportsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	filed: z.stringbool().optional(),
	limit: pageLimit(SANCTIONS_CASE_QUERY),
});

export type ListOfacReportsQueryDto = z.output<
	typeof listOfacReportsQuerySchema
>;

export const fileOfacReportSchema = contract(
	'FileOfacReport',
	z.strictObject({
		orsReference: safeDisplayString
			.min(1)
			.max(OFAC_ORS_REFERENCE_MAX_LENGTH)
			.meta({
				description: 'The reference the OFAC Reporting System gave the filing',
			}),
	})
);

export type FileOfacReportDto = z.output<typeof fileOfacReportSchema>;

export const closeOfacReportSchema = contract(
	'CloseOfacReport',
	z.strictObject({
		note: requiredText(
			OFAC_REPORT_CLOSE_NOTE_MAX_LENGTH,
			'Why no filing is required, kept with the report'
		),
	})
);

export type CloseOfacReportDto = z.output<typeof closeOfacReportSchema>;
