/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	SERVICE_MOUNT_LIMITS,
	SERVICE_MOUNT_MESSAGES,
	VOLUME_NAME_PATTERN,
} from '@snapflow/schemas/service/constants/service-mount.constants';
import {
	ServiceMountType,
	serviceMountTypeSchema,
} from '@snapflow/schemas/service/enums/service-mount-type.enum';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { OpenedServiceMount } from '../types/service-mount.types';
import {
	isAbsoluteMountPath,
	isValidMountFilePath,
	relativeMountFilePath,
} from '../utils/mount-path.util';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const mountPath = z
	.string()
	.min(1)
	.max(SERVICE_MOUNT_LIMITS.MAXIMUM_PATH_LENGTH)
	.refine(isAbsoluteMountPath, SERVICE_MOUNT_MESSAGES.MOUNT_PATH_ABSOLUTE)
	.meta({
		description: 'Path inside the container',
		example: '/var/lib/app',
	});

const volumeName = z
	.string()
	.regex(VOLUME_NAME_PATTERN, SERVICE_MOUNT_MESSAGES.VOLUME_NAME)
	.meta({
		description:
			'Name of the directory on the service data volume; volume mounts with the same name share their data',
		example: 'data',
	});

const filePath = z
	.string()
	.max(SERVICE_MOUNT_LIMITS.MAXIMUM_PATH_LENGTH)
	.overwrite(relativeMountFilePath)
	.meta({
		description:
			'Relative name of the file mount, unique per service; leading slashes are removed',
		example: 'config/app.toml',
	});

const content = z
	.string()
	.max(SERVICE_MOUNT_LIMITS.MAXIMUM_FILE_MOUNTS_BYTES)
	.meta({ description: 'Content of the file mount' });

const serviceName = z.string().meta({
	description: 'Compose service the mount belongs to; null for applications',
});

export const serviceMountSchema = contract(
	'ServiceMount',
	z.object({
		id: z.string(),
		serviceId: z.string(),
		type: serviceMountTypeSchema,
		volumeName: z.string().nullable(),
		filePath: z.string().nullable(),
		content: z.string().nullable().meta({
			description:
				'Content of the file mount; null for volume mounts and without the env_vars read permission',
		}),
		mountPath: z.string(),
		serviceName: z.string().nullable(),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type ServiceMountDto = z.input<typeof serviceMountSchema>;

export function toServiceMountDto(
	mount: OpenedServiceMount,
	contentReadable: boolean
): ServiceMountDto {
	return {
		id: mount.id,
		serviceId: mount.serviceId,
		type: mount.type,
		volumeName: mount.volumeName,
		filePath: mount.filePath,
		content: contentReadable ? mount.content : null,
		mountPath: mount.mountPath,
		serviceName: mount.serviceName,
		createdAt: mount.createdAt.toISOString(),
		updatedAt: mount.updatedAt.toISOString(),
	};
}

export const serviceVolumeSchema = contract(
	'ServiceVolume',
	z.object({
		name: z.string().meta({
			description:
				'Name of a volume mount, or of a volume the deployed Compose file declares',
			example: 'data',
		}),
	})
);

export type ServiceVolumeDto = z.input<typeof serviceVolumeSchema>;

export interface MountSource {
	type: ServiceMountType;
	volumeName?: string | null;
	filePath?: string | null;
}

export interface MountSourceIssue {
	path: 'volumeName' | 'filePath';
	message: string;
}

export function mountSourceIssue(mount: MountSource): MountSourceIssue | null {
	if (mount.type === ServiceMountType.VOLUME) {
		return mount.volumeName
			? null
			: {
					path: 'volumeName',
					message: SERVICE_MOUNT_MESSAGES.VOLUME_NAME_REQUIRED,
				};
	}
	if (!mount.filePath?.trim()) {
		return {
			path: 'filePath',
			message: SERVICE_MOUNT_MESSAGES.FILE_PATH_REQUIRED,
		};
	}
	return isValidMountFilePath(mount.filePath)
		? null
		: { path: 'filePath', message: `Invalid file path: ${mount.filePath}` };
}

export const createServiceMountSchema = contract(
	'CreateServiceMount',
	z
		.strictObject({
			type: serviceMountTypeSchema,
			volumeName: volumeName.optional(),
			filePath: filePath.optional(),
			content: content.optional(),
			mountPath,
			serviceName: serviceName.optional(),
		})
		.superRefine((mount, context) => {
			const issue = mountSourceIssue(mount);
			if (issue) {
				context.addIssue({
					code: 'custom',
					path: [issue.path],
					message: issue.message,
				});
			}
		})
);

export type CreateServiceMountDto = z.output<typeof createServiceMountSchema>;

export const updateServiceMountSchema = contract(
	'UpdateServiceMount',
	z.strictObject({
		type: serviceMountTypeSchema.optional(),
		volumeName: volumeName.optional(),
		filePath: filePath.optional(),
		content: content.optional(),
		mountPath: mountPath.optional(),
		serviceName: serviceName.nullable().optional(),
		expectedContent: z.string().nullable().optional().meta({
			description:
				'Content the editor loaded; a different stored content fails with a conflict',
		}),
	})
);

export type UpdateServiceMountDto = z.output<typeof updateServiceMountSchema>;
