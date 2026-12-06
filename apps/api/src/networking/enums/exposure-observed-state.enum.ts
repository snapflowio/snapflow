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

export const EXPOSURE_OBSERVED_STATE = {
	PENDING: 'pending',
	ACTIVE: 'active',
	DEGRADED: 'degraded',
	FAILED: 'failed',
	DELETING: 'deleting',
	DELETED: 'deleted',
} as const;
export type ExposureObservedState =
	(typeof EXPOSURE_OBSERVED_STATE)[keyof typeof EXPOSURE_OBSERVED_STATE];

export const exposureObservedStateSchema = contract(
	'ExposureObservedState',
	z.enum(EXPOSURE_OBSERVED_STATE)
);
