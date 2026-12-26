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

export const effectivePermissionsSchema = contract(
	'EffectivePermissions',
	z.object({
		memberId: z.string(),
		roles: z.array(z.string()).meta({
			description: 'Roles the member holds in the active organization',
		}),
		permissions: z.record(z.string(), z.array(z.string())).meta({
			description:
				'Actions this credential can take in the active organization, by resource. An API key never holds more than the key was given, a support session only what support may do.',
		}),
		allProjects: z.boolean().meta({
			description:
				'True when the credential reaches every project; otherwise the permissions apply only to the projects the member or API key was given',
		}),
	})
);

export type EffectivePermissionsDto = z.input<
	typeof effectivePermissionsSchema
>;
