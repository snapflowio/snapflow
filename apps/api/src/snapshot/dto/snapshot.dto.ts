/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import * as z from 'zod';
import {
	BUILD_INFO_EXAMPLES,
	buildInfoSchema,
	toBuildInfoDto,
} from '../../build/dto/build-info.dto';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { SNAPSHOT_ENTRYPOINT_DESCRIPTION } from '../constants/snapshot.constants';
import type { Snapshot } from '../entities/snapshot.entity';
import { snapshotStateSchema } from '../enums/snapshot-state.enum';

export const snapshotSchema = contract(
	'Snapshot',
	z.object({
		id: z.string(),
		organizationId: z.string().optional(),
		general: z.boolean(),
		name: z.string(),
		imageName: z.string().optional(),
		state: snapshotStateSchema,
		size: z.number().nullable(),
		entrypoint: z
			.array(z.string())
			.nullable()
			.meta({ description: SNAPSHOT_ENTRYPOINT_DESCRIPTION }),
		cpu: z.int(),
		gpu: z.int(),
		gpuType: gpuTypeSchema.optional().meta({
			description: 'The GPU type assigned to the snapshot',
			example: 'rtx_4090',
		}),
		mem: z.int(),
		disk: z.int(),
		errorReason: z.string().nullable(),
		createdAt: z.iso.datetime(),
		updatedAt: z.iso.datetime(),
		lastUsedAt: nullableTimestamp,
		buildInfo: buildInfoSchema
			.optional()
			.meta({ description: 'Build information for the snapshot' }),
		initialMachineId: z.string().optional().meta({
			description: 'The initial machine ID of the snapshot',
			example: 'machine123',
		}),
		ref: z.string().optional().meta({
			description: 'The snapshot reference',
			example: BUILD_INFO_EXAMPLES.snapshotRef,
		}),
	})
);

export type SnapshotDto = z.input<typeof snapshotSchema>;

export function toSnapshotDto(snapshot: Snapshot): SnapshotDto {
	return {
		id: snapshot.id,
		organizationId: snapshot.organizationId ?? undefined,
		general: snapshot.general,
		name: snapshot.name,
		imageName: snapshot.imageName,
		state: snapshot.state,
		size: snapshot.size ?? null,
		entrypoint: snapshot.entrypoint ?? null,
		cpu: snapshot.cpu,
		gpu: snapshot.gpu,
		gpuType: snapshot.gpuType ?? undefined,
		mem: snapshot.mem,
		disk: snapshot.disk,
		errorReason: snapshot.errorReason ?? null,
		createdAt: snapshot.createdAt.toISOString(),
		updatedAt: snapshot.updatedAt.toISOString(),
		lastUsedAt: toIsoStringOrNull(snapshot.lastUsedAt),
		buildInfo: snapshot.buildInfo
			? toBuildInfoDto(snapshot.buildInfo)
			: undefined,
		initialMachineId: snapshot.initialMachineId ?? undefined,
		ref: snapshot.ref ?? undefined,
	};
}

export const snapshotPageSchema = cursorPage('SnapshotPage', snapshotSchema);

export type SnapshotPageDto = z.input<typeof snapshotPageSchema>;
