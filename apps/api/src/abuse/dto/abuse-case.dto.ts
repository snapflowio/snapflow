/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { AbuseCase } from '../entities/abuse-case.entity';
import { abuseCaseStatusSchema } from '../enums/abuse-case-status.enum';
import { AbuseSignalKind } from '../enums/abuse-signal-kind.enum';
import { machineAbuseFindingSchema } from './machine-abuse-report.dto';

const abuseFindingSchema = contract(
	'AbuseFinding',
	z.object({
		...machineAbuseFindingSchema.shape,
		lastSeenAt: z.iso.datetime(),
	})
);

export const abuseCaseSchema = contract(
	'AbuseCase',
	z.object({
		id: z.uuid(),
		sandboxId: z.uuid(),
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
	})
);

export type AbuseCaseDto = z.input<typeof abuseCaseSchema>;

export function toAbuseCaseDto(abuseCase: AbuseCase): AbuseCaseDto {
	return {
		id: abuseCase.id,
		sandboxId: abuseCase.sandboxId,
		organizationId: abuseCase.organizationId,
		machineId: abuseCase.machineId,
		status: abuseCase.status,
		findings: Object.values(AbuseSignalKind).flatMap((kind) => {
			const finding = abuseCase.findings[kind];
			return finding ? [{ kind, ...finding }] : [];
		}),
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
	};
}

export const abuseCasePageSchema = cursorPage('AbuseCasePage', abuseCaseSchema);

export type AbuseCasePageDto = z.input<typeof abuseCasePageSchema>;

export const abuseCaseListQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	status: abuseCaseStatusSchema
		.optional()
		.meta({ description: 'Only cases in this status' }),
});

export type AbuseCaseListQueryDto = z.output<typeof abuseCaseListQuerySchema>;
