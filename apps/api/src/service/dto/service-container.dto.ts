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
import { nonnegativeInteger } from '../../common/dto/fields/number.field';
import { workloadContainerStatusSchema } from '../../machine/dto/contract/workload-observed-status.dto';

export const serviceContainerSchema = contract(
	'ServiceContainer',
	z.object({
		workloadId: z.uuid(),
		replicaIndex: nonnegativeInteger,
		...workloadContainerStatusSchema.shape,
	})
);

export const restartServiceContainerSchema = contract(
	'RestartServiceContainer',
	z.strictObject({
		workloadId: z.uuid().meta({
			description: 'Running replica of the container, from the containers list',
		}),
	})
);

export type RestartServiceContainerDto = z.output<
	typeof restartServiceContainerSchema
>;

export const serviceContainersSchema = contract(
	'ServiceContainers',
	z.object({ containers: z.array(serviceContainerSchema) })
);

export type ServiceContainersDto = z.input<typeof serviceContainersSchema>;
