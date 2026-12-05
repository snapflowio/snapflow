/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import type { AbuseCaseActionRecord } from '../entities/abuse-case-action.entity';
import { abuseReportCategorySchema } from '../enums/abuse-report-category.enum';
import { abuseCaseActionRecordFields } from './abuse-report.dto';

const abuseAppealActionSchema = contract(
	'AbuseAppealAction',
	abuseCaseActionRecordFields.pick({ action: true, createdAt: true })
);

type AbuseAppealActionDto = z.input<typeof abuseAppealActionSchema>;

export function toAbuseAppealActionDto(
	record: AbuseCaseActionRecord
): AbuseAppealActionDto {
	return {
		action: record.action,
		createdAt: record.createdAt.toISOString(),
	};
}

export const abuseAppealSchema = contract(
	'AbuseAppeal',
	z.object({
		caseId: z.uuid(),
		sandboxId: z.string(),
		categories: z.array(abuseReportCategorySchema).meta({
			description: 'Categories of the reports that led to the actions',
		}),
		actions: z.array(abuseAppealActionSchema),
		appealable: z
			.boolean()
			.meta({ description: 'Whether an appeal can be filed now' }),
		counterNoticeRequired: z.boolean().meta({
			description:
				'Whether the appeal must include a DMCA counter-notice (17 USC 512(g)(3))',
		}),
		appealedAt: nullableTimestamp,
		resolvedAt: nullableTimestamp,
	})
);

export type AbuseAppealDto = z.input<typeof abuseAppealSchema>;
