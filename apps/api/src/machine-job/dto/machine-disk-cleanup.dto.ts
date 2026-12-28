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
import { freeDiskSpaceResultSchema } from '../../machine/dto/contract/free-disk-space.dto';
import type { Job } from '../entities/job.entity';
import { jobStatusSchema } from '../enums/job-status.enum';

export const machineDiskCleanupSchema = contract(
	'MachineDiskCleanup',
	z.object({
		id: z.uuid().meta({ description: 'The cleanup job' }),
		status: jobStatusSchema.meta({ description: 'Where the cleanup stands' }),
		requestedAt: z.iso
			.datetime()
			.meta({ description: 'When the host asked for the cleanup' }),
		finishedAt: z.iso.datetime().optional().meta({
			description: 'When the machine reported the cleanup finished',
		}),
		errorMessage: z
			.string()
			.optional()
			.meta({ description: 'Why the cleanup failed' }),
		result: freeDiskSpaceResultSchema.optional().meta({
			description:
				'What the machine deleted and the free space before and after',
		}),
	})
);

export type MachineDiskCleanupDto = z.input<typeof machineDiskCleanupSchema>;

export const latestMachineDiskCleanupSchema = contract(
	'LatestMachineDiskCleanup',
	z.object({
		cleanup: machineDiskCleanupSchema.nullable().meta({
			description:
				'The most recent cleanup, or null when the host never asked for one',
		}),
	})
);

export type LatestMachineDiskCleanupDto = z.input<
	typeof latestMachineDiskCleanupSchema
>;

export function toMachineDiskCleanupDto(
	job: Job,
	finished: boolean
): MachineDiskCleanupDto {
	return {
		id: job.id,
		status: job.status,
		requestedAt: job.createdAt.toISOString(),
		finishedAt: finished ? job.updatedAt.toISOString() : undefined,
		errorMessage: job.errorMessage || undefined,
		result: job.resultMetadata?.freeDiskSpace,
	};
}
