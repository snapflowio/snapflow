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
import { VOLUME_LIMITS } from '../constants/volume.constants';
import { volumeBackupEnabled } from './fields/volume-backup-enabled.field';

export const updateVolumeSchema = contract(
	'UpdateVolume',
	z.strictObject({
		targetSizeGiB: z
			.int()
			.min(VOLUME_LIMITS.MINIMUM_SIZE_GIB)
			.max(VOLUME_LIMITS.MAXIMUM_SIZE_GIB)
			.optional()
			.meta({
				description:
					'New volume size in GiB; only a volume no sandbox has mounted can grow, and volumes cannot shrink',
			}),
		backupEnabled: volumeBackupEnabled.optional(),
	})
);

export type UpdateVolumeDto = z.output<typeof updateVolumeSchema>;
