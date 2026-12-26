/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { rollbackStateSchema } from '@snapflow/schemas/deployment/enums/rollback-state.enum';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { Rollback } from '../entities/rollback.entity';

export const rollbackSchema = contract(
	'Rollback',
	z.object({
		id: z.string().meta({ description: 'Rollback ID' }),
		serviceId: z.string(),
		version: z.int().meta({
			description: 'Version of the service this rollback restores',
		}),
		deploymentId: z.string().nullable().meta({
			description: 'Deployment that produced this version',
		}),
		state: rollbackStateSchema,
		live: z.boolean().meta({
			description: 'Whether the service runs this version now',
		}),
		images: z.record(z.string(), z.string()).meta({
			description:
				'Image of each container of this version, and of the repository files that a Compose project mounts. An image stays in its own registry until the platform registry has a copy',
		}),
		createdAt: z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE }),
	})
);

export type RollbackDto = z.input<typeof rollbackSchema>;

export function toRollbackDto(
	serviceId: string,
	rollback: Rollback,
	liveVersionId: string | null
): RollbackDto {
	return {
		id: rollback.id,
		serviceId,
		version: rollback.version,
		deploymentId: rollback.deploymentId,
		state: rollback.state,
		live: rollback.versionId === liveVersionId,
		images: rollback.images,
		createdAt: rollback.createdAt.toISOString(),
	};
}

export const rollbackListSchema = contract(
	'RollbackList',
	z.object({
		items: z.array(rollbackSchema).meta({
			description: 'Rollbacks of the service, newest version first',
		}),
	})
);

export type RollbackListDto = z.input<typeof rollbackListSchema>;
