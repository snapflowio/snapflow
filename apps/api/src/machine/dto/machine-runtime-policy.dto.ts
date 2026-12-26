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

export const machineRuntimePolicySchema = contract(
	'MachineRuntimePolicy',
	z.object({
		guestRegistryUrl: z.url().meta({
			description: 'Registry the machine reads its guest platform from',
		}),
		serialConsoleEnabled: z.boolean(),
		connectionToken: z.string().meta({
			description:
				'Machine-scoped connection capability; it does not authorize the control-plane API',
		}),
	})
);

export type MachineRuntimePolicyDto = z.input<
	typeof machineRuntimePolicySchema
>;
