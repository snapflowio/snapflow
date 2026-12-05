/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAXIMUM_SANDBOX_GPUS } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import * as z from 'zod';
import { nonnegativeInteger } from '../../../common/dto/fields/number.field';
import { gpuTypeSchema } from '../../../machine/enums/gpu-type.enum';

export const sandboxGpu = nonnegativeInteger.max(MAXIMUM_SANDBOX_GPUS);

export const gpuTypePreferences = z.array(gpuTypeSchema).nonempty();
