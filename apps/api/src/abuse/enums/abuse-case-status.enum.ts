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

export const AbuseCaseStatus = {
	OBSERVED: 'observed',
	THROTTLED: 'throttled',
	SUSPENSION_PROPOSED: 'suspension_proposed',
	SUSPENDED: 'suspended',
	RESOLVED: 'resolved',
} as const;

export type AbuseCaseStatus =
	(typeof AbuseCaseStatus)[keyof typeof AbuseCaseStatus];

export const abuseCaseStatusSchema = contract(
	'AbuseCaseStatus',
	z.enum(AbuseCaseStatus)
);
