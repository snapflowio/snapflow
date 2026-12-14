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

export const EXPOSURE_BACKEND_STATE = {
	PENDING: 'pending',
	ACTIVE: 'active',
	DRAINING: 'draining',
	FAILED: 'failed',
	RELEASED: 'released',
} as const;
export type ExposureBackendState =
	(typeof EXPOSURE_BACKEND_STATE)[keyof typeof EXPOSURE_BACKEND_STATE];

export const exposureBackendStateSchema = contract(
	'ExposureBackendState',
	z.enum(EXPOSURE_BACKEND_STATE)
);
