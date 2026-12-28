/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { SERVICE_PATCH_LIMITS } from '@snapflow/schemas/service/constants/service-patch.constants';
import { servicePatchTypeSchema } from '@snapflow/schemas/service/enums/service-patch-type.enum';
import {
	normalizedPatchPath,
	patchPathIssue,
} from '@snapflow/schemas/service/utils/patch-path.util';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { OpenedServicePatch } from '../types/service-patch.types';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const filePath = z
	.string()
	.superRefine((value, context) => {
		const message = patchPathIssue(value);
		if (message) context.addIssue({ code: 'custom', message });
	})
	.overwrite(normalizedPatchPath)
	.meta({
		description:
			'File the patch changes, relative to the root of the repository; unique per service',
		example: 'src/config.json',
	});

const content = z
	.string()
	.max(SERVICE_PATCH_LIMITS.MAXIMUM_PATCHES_BYTES)
	.meta({
		description:
			'Whole content of the file; a missing line break at the end is added. Ignored for delete patches',
	});

const enabled = z.boolean().meta({
	description: 'Whether the next deploy applies the patch',
});

export const servicePatchSchema = contract(
	'ServicePatch',
	z.object({
		id: z.string(),
		serviceId: z.string(),
		type: servicePatchTypeSchema,
		filePath: z.string(),
		content: z.string().nullable().meta({
			description:
				'Content of the file; null when your role cannot read environment variables',
		}),
		enabled,
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type ServicePatchDto = z.input<typeof servicePatchSchema>;

export function toServicePatchDto(
	patch: OpenedServicePatch,
	contentReadable: boolean
): ServicePatchDto {
	return {
		id: patch.id,
		serviceId: patch.serviceId,
		type: patch.type,
		filePath: patch.filePath,
		content: contentReadable ? patch.content : null,
		enabled: patch.enabled,
		createdAt: patch.createdAt.toISOString(),
		updatedAt: patch.updatedAt.toISOString(),
	};
}

export const createServicePatchSchema = contract(
	'CreateServicePatch',
	z.strictObject({
		type: servicePatchTypeSchema,
		filePath,
		content: content.optional(),
	})
);

export type CreateServicePatchDto = z.output<typeof createServicePatchSchema>;

export const updateServicePatchSchema = contract(
	'UpdateServicePatch',
	z.strictObject({
		type: servicePatchTypeSchema.optional(),
		filePath: filePath.optional(),
		content: content.optional(),
		enabled: enabled.optional(),
		expectedContent: z.string().optional().meta({
			description:
				'Content the editor loaded; a different stored content fails with a conflict',
		}),
	})
);

export type UpdateServicePatchDto = z.output<typeof updateServicePatchSchema>;
