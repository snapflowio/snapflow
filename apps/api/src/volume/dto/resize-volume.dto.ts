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

const MAXIMUM_VOLUME_SIZE_GIB = 16_384;

export const resizeVolumeSchema = contract(
	'ResizeVolumeDto',
	z.strictObject({
		targetSizeGiB: z.int().min(1).max(MAXIMUM_VOLUME_SIZE_GIB).meta({
			description: 'New volume size in GiB. Persistent volumes cannot shrink.',
		}),
	})
);

export type ResizeVolumeDto = z.output<typeof resizeVolumeSchema>;
