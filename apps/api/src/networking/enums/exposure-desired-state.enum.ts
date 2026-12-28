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

export const EXPOSURE_DESIRED_STATE = {
	ACTIVE: 'active',
	DISABLED: 'disabled',
	DELETING: 'deleting',
	DELETED: 'deleted',
} as const;
export type ExposureDesiredState =
	(typeof EXPOSURE_DESIRED_STATE)[keyof typeof EXPOSURE_DESIRED_STATE];

export const exposureDesiredStateSchema = contract(
	'ExposureDesiredState',
	z.enum(EXPOSURE_DESIRED_STATE)
);
