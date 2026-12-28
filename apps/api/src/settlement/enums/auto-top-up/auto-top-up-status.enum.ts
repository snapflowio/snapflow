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

export const AutoTopUpStatus = {
	OFF: 'off',
	NOT_ENABLED: 'not_enabled',
	ON: 'on',
	PAUSED: 'paused',
	FAILING: 'failing',
} as const;

export type AutoTopUpStatus =
	(typeof AutoTopUpStatus)[keyof typeof AutoTopUpStatus];

export const autoTopUpStatusSchema = contract(
	'AutoTopUpStatus',
	z.enum(AutoTopUpStatus)
);
