/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import * as z from 'zod';

export const newVolumeSize = z
	.int()
	.min(VOLUME_SIZE_LIMITS.MINIMUM_GIB)
	.max(VOLUME_SIZE_LIMITS.MAXIMUM_CREATED_GIB);

export const grownVolumeSize = z
	.int()
	.min(VOLUME_SIZE_LIMITS.MINIMUM_GIB)
	.max(VOLUME_SIZE_LIMITS.MAXIMUM_GIB);
