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

export enum MachineUnavailableReason {
	FULL = 'full',
	TOO_SMALL = 'too_small',
	OFFLINE = 'offline',
	NOT_OFFERED = 'not_offered',
	PAUSED = 'paused',
	NOT_QUALIFIED = 'not_qualified',
	EXPOSURE_LIMITED = 'exposure_limited',
	OUTSIDE_PLACEMENT_POLICY = 'outside_placement_policy',
	ISOLATION_NOT_ALLOWED = 'isolation_not_allowed',
	VOLUME_ELSEWHERE = 'volume_elsewhere',
	VOLUME_NOT_ACCEPTED = 'volume_not_accepted',
	MISSING_FEATURE = 'missing_feature',
	GPU_ONLY = 'gpu_only',
	INTERRUPTIBLE_ONLY = 'interruptible_only',
	GPU_STOPPED = 'gpu_stopped',
}

export const machineUnavailableReasonSchema = contract(
	'MachineUnavailableReason',
	z.enum(MachineUnavailableReason)
);
