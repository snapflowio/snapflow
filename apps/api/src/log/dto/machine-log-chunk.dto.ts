/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { machineLogSourceKindSchema } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { logStreamSchema } from '@snapflow/schemas/log/enums/log-stream.enum';
import { logContainerName } from '@snapflow/schemas/log/schemas/log-query.schema';
import * as z from 'zod';
import { positiveInteger } from '../../common/dto/fields/number.field';
import { MACHINE_LOG_LIMITS } from '../constants/log.constants';

const sequence = z.int().min(1).meta({ format: 'int64' });

export const logChunkRangeSchema = contract(
	'LogChunkRange',
	z
		.object({
			sourceKind: machineLogSourceKindSchema,
			sourceId: z.uuid(),
			assignmentGeneration: positiveInteger
				.optional()
				.meta({ description: 'Assignment generation of a workload source' }),
			container: logContainerName,
			stream: logStreamSchema,
			seqFrom: sequence,
			seqTo: sequence,
		})
		.refine((range) => range.seqTo >= range.seqFrom, {
			path: ['seqTo'],
			message: 'Must not be lower than seqFrom',
		})
);

export type LogChunkRange = z.output<typeof logChunkRangeSchema>;

const logChunkUploadSchema = contract(
	'LogChunkUpload',
	z.object({
		range: logChunkRangeSchema,
		bytes: positiveInteger
			.max(MACHINE_LOG_LIMITS.MAXIMUM_CHUNK_BYTES)
			.meta({ description: 'Exact size of the compressed chunk' }),
	})
);

export const logChunkTargetsRequestSchema = contract(
	'LogChunkTargetsRequest',
	z.object({
		chunks: z
			.array(logChunkUploadSchema)
			.min(1)
			.max(MACHINE_LOG_LIMITS.MAXIMUM_CHUNKS_PER_REQUEST),
	})
);

export type LogChunkTargetsRequest = z.output<
	typeof logChunkTargetsRequestSchema
>;

export const logChunkTargetSchema = contract(
	'LogChunkTarget',
	z.object({
		objectKey: z.string(),
		uploadUrl: z.url(),
		contentType: z.string(),
	})
);

export const logChunkTargetsSchema = contract(
	'LogChunkTargets',
	z.object({ targets: z.array(logChunkTargetSchema) })
);

export type LogChunkTargets = z.input<typeof logChunkTargetsSchema>;

export const logChunkIndexSchema = contract(
	'LogChunkIndex',
	z.object({
		...logChunkUploadSchema.shape,
		firstAt: z.iso.datetime(),
		lastAt: z.iso.datetime(),
	})
);

export type LogChunkIndex = z.output<typeof logChunkIndexSchema>;

export const logChunkIndexRequestSchema = contract(
	'LogChunkIndexRequest',
	z.object({
		chunks: z
			.array(logChunkIndexSchema)
			.min(1)
			.max(MACHINE_LOG_LIMITS.MAXIMUM_CHUNKS_PER_REQUEST),
	})
);

export type LogChunkIndexRequest = z.output<typeof logChunkIndexRequestSchema>;
