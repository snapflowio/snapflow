/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { displayName } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import * as z from 'zod';
import { volumeBackupEnabled } from './fields/volume-backup-enabled.field';
import { newVolumeSize } from './fields/volume-size.field';

export const createVolumeSchema = contract(
	'CreateVolume',
	z.strictObject({
		name: displayName,
		sizeGiB: newVolumeSize.meta({
			description: 'Persistent block volume size in GiB',
			example: VOLUME_SIZE_LIMITS.DEFAULT_GIB,
		}),
		backupEnabled: volumeBackupEnabled.default(true),
	})
);

export type CreateVolumeDto = z.output<typeof createVolumeSchema>;
