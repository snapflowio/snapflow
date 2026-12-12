/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { VOLUME_LIMITS } from '../constants/volume.constants';
import { volumeBackupEnabled } from './fields/volume-backup-enabled.field';

export const createVolumeSchema = contract(
	'CreateVolume',
	z.strictObject({
		name: safeDisplayString,
		sizeGiB: z
			.int()
			.min(VOLUME_LIMITS.MINIMUM_SIZE_GIB)
			.max(VOLUME_LIMITS.MAXIMUM_CREATED_SIZE_GIB)
			.meta({
				description: 'Persistent block volume size in GiB',
				example: VOLUME_LIMITS.EXAMPLE_SIZE_GIB,
			}),
		backupEnabled: volumeBackupEnabled.default(true),
	})
);

export type CreateVolumeDto = z.output<typeof createVolumeSchema>;
