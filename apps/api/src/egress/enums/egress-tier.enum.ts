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

export const EgressTier = {
	NEW: 'new',
	TRUSTED: 'trusted',
	VERIFIED: 'verified',
} as const;

export type EgressTier = (typeof EgressTier)[keyof typeof EgressTier];

export const egressTierSchema = contract(
	'EgressTier',
	z.enum(EgressTier).meta({
		description:
			'Outbound network tier: new organizations get a low rate and monthly volume, trusted ones a higher rate and volume, and verified ones only the machine limit',
	})
);
