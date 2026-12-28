/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryInteger } from '@snapflow/schemas/common/fields/query.field';
import * as z from 'zod';
import { MINIMUM_POSITIVE_INTEGER } from '../../common/constants/integer.constants';

export const machineWorkloadSecretsQuerySchema = z.strictObject({
	assignmentGeneration: queryInteger()
		.min(MINIMUM_POSITIVE_INTEGER)
		.meta({ description: 'Assignment generation the machine converges' }),
	specGeneration: queryInteger()
		.min(MINIMUM_POSITIVE_INTEGER)
		.meta({ description: 'Spec generation the machine converges' }),
});

export type MachineWorkloadSecretsQueryDto = z.output<
	typeof machineWorkloadSecretsQuerySchema
>;
