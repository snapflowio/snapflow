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
import { uint64 } from '../fields/machine-contract.field';

export const DISK_CLEANUP_LIMITS = {
	RECLAIMED_ITEMS: 10_000,
	ITEM_LENGTH: 512,
} as const;

export enum ReclaimedDiskKind {
	IMAGE = 'image',
	BUILD_CACHE = 'build_cache',
	TEMPLATE = 'template',
}

export const reclaimedDiskKindSchema = contract(
	'ReclaimedDiskKind',
	z.enum(ReclaimedDiskKind)
);

export const reclaimedDiskSchema = contract(
	'ReclaimedDisk',
	z.strictObject({
		kind: reclaimedDiskKindSchema.meta({
			description: 'What kind of cached data the machine deleted',
		}),
		item: z.string().max(DISK_CLEANUP_LIMITS.ITEM_LENGTH).meta({
			description:
				'The cached image reference, or the cache key of a build cache or runtime template',
		}),
		bytes: uint64.meta({ description: 'Disk space the item held' }),
	})
);

export const freeDiskSpaceResultSchema = contract(
	'FreeDiskSpaceResult',
	z.strictObject({
		reclaimed: z
			.array(reclaimedDiskSchema)
			.max(DISK_CLEANUP_LIMITS.RECLAIMED_ITEMS)
			.meta({
				description: 'Every cached item the machine deleted, oldest use first',
			}),
		reclaimedBytes: uint64.meta({
			description: 'Disk space the deleted items held',
		}),
		filesystemBytes: uint64.meta({
			description: 'Size of the filesystem that holds Snapflow data',
		}),
		availableBytesBefore: uint64.meta({
			description: 'Free space on that filesystem before the cleanup',
		}),
		availableBytesAfter: uint64.meta({
			description: 'Free space on that filesystem after the cleanup',
		}),
	})
);

export type FreeDiskSpaceResult = z.output<typeof freeDiskSpaceResultSchema>;
