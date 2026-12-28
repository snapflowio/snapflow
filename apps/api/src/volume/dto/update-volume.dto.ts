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
import { volumeBackupEnabled } from './fields/volume-backup-enabled.field';
import { grownVolumeSize } from './fields/volume-size.field';

export const updateVolumeSchema = contract(
	'UpdateVolume',
	z.strictObject({
		targetSizeGiB: grownVolumeSize.optional().meta({
			description:
				'New volume size in GiB; the volume must not be attached to a sandbox or service, and volumes cannot shrink',
		}),
		backupEnabled: volumeBackupEnabled.optional(),
	})
);

export type UpdateVolumeDto = z.output<typeof updateVolumeSchema>;
