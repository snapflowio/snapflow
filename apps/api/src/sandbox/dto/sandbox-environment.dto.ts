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

export const setSandboxEnvironmentSchema = contract(
	'SetSandboxEnvironment',
	z
		.strictObject({
			environmentId: z.uuid().nullable().meta({
				description:
					'Environment the sandbox moves into; null takes it out of its project',
			}),
			joinEnvironmentNetwork: z.boolean().default(false).meta({
				description:
					'Whether the sandbox joins the private network of the environment. It connects while both run on the same machine',
			}),
		})
		.superRefine(({ environmentId, joinEnvironmentNetwork }, context) => {
			if (environmentId !== null || !joinEnvironmentNetwork) return;
			context.addIssue({
				code: 'custom',
				path: ['joinEnvironmentNetwork'],
				message: 'Only a sandbox in an environment can join its network',
			});
		})
);

export type SetSandboxEnvironmentDto = z.output<
	typeof setSandboxEnvironmentSchema
>;
