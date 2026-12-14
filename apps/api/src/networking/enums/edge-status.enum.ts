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

export const EDGE_STATUS = {
	ENROLLING: 'enrolling',
	ACTIVE: 'active',
	DRAINING: 'draining',
	DISABLED: 'disabled',
} as const;
export type EdgeStatus = (typeof EDGE_STATUS)[keyof typeof EDGE_STATUS];

export const edgeStatusSchema = contract('EdgeStatus', z.enum(EDGE_STATUS));
