/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { abuseReportCategorySchema } from '@snapflow/schemas/abuse/fields/abuse-report-category.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { workloadOwnerKindSchema } from '../../workload/enums/workload-owner-kind.enum';
import type { AbuseCaseActionRecord } from '../entities/abuse-case-action.entity';
import { abuseAppealOutcomeSchema } from './abuse-appeal-record.dto';
import { abuseFindingSchema } from './abuse-case.dto';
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

const abuseResourceSchema = contract(
	'AbuseResource',
	z
		.object({
			kind: workloadOwnerKindSchema,
			id: z.string().meta({
				description: 'ID of the sandbox, service or preview deployment',
			}),
			name: z.string(),
		})
		.meta({ description: 'What the case is about' })
);

export type AbuseResource = z.input<typeof abuseResourceSchema>;

export const abuseAppealSchema = contract(
	'AbuseAppeal',
	z.object({
		caseId: z.uuid(),
		resource: abuseResourceSchema,
		categories: z.array(abuseReportCategorySchema).meta({
			description:
				'Categories of the reports that led to the actions; empty when automatic detection opened the case',
		}),
		findings: z.array(abuseFindingSchema).meta({
			description:
				'What automatic detection saw on the workload, with when it was last seen',
		}),
		firstSeenAt: z.iso.datetime(),
		throttledAt: nullableTimestamp.meta({
			description: 'When automatic detection limited the network traffic',
		}),
		resumeAvailableAt: nullableTimestamp.meta({
			description:
				'From when your organization can release the workload that automatic detection stopped; null when a person must decide',
		}),
		actions: z.array(abuseAppealActionSchema),
		appealable: z
			.boolean()
			.meta({ description: 'Whether an appeal can be filed now' }),
		counterNoticeRequired: z.boolean().meta({
			description:
				'Whether the appeal must include a DMCA counter-notice (17 USC 512(g)(3))',
		}),
		appeal: abuseAppealOutcomeSchema.nullable().meta({
			description: 'The latest appeal and its decision',
		}),
		resolvedAt: nullableTimestamp,
	})
);

export type AbuseAppealDto = z.input<typeof abuseAppealSchema>;
