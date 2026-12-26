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

export const AbuseEnforcementMode = {
	OBSERVE: 'observe',
	ENFORCE: 'enforce',
} as const;

export type AbuseEnforcementMode =
	(typeof AbuseEnforcementMode)[keyof typeof AbuseEnforcementMode];

export const abuseEnforcementModeSchema = contract(
	'AbuseEnforcementMode',
	z.enum(AbuseEnforcementMode).meta({
		description:
			'Observe only counts abuse signals; enforce drops over-limit traffic and slows down or stops workloads whose abuse does not end',
	})
);
