/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { serviceChangeTypeSchema } from '@snapflow/schemas/service/enums/service-change-type.enum';
import { serviceConfigurationFieldSchema } from '@snapflow/schemas/service/enums/service-configuration-field.enum';
import * as z from 'zod';

export const serviceChangeSchema = contract(
	'ServiceChange',
	z.object({
		field: serviceConfigurationFieldSchema,
		key: z.string().nullable().meta({
			description:
				'Variable name of an env change or mount path of a mounts change; null for the other fields',
			example: 'DATABASE_URL',
		}),
		type: serviceChangeTypeSchema,
		requiresDeploy: z.boolean().meta({
			description:
				'Whether only a deployment applies the change; a reload applies the others',
		}),
	})
);

export type ServiceChangeDto = z.input<typeof serviceChangeSchema>;

export const serviceChangesSchema = contract(
	'ServiceChanges',
	z.object({
		deployed: z.boolean().meta({
			description:
				'Whether the service has a deployed configuration to compare with',
		}),
		changes: z.array(serviceChangeSchema).meta({
			description:
				'What differs between the saved and the deployed configuration; never includes values',
		}),
	})
);

export type ServiceChangesDto = z.input<typeof serviceChangesSchema>;
