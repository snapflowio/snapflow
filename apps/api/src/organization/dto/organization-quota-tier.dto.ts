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
import { nullableInteger } from '../../common/dto/fields/number.field';
import { quotaTierSchema } from './quota-tier.dto';

export const organizationQuotaTierSchema = contract(
	'OrganizationQuotaTier',
	z.object({
		tier: z.int().meta({
			description:
				'Tier the organization holds; 0 until an owner verifies their email address',
		}),
		nextTier: nullableInteger.meta({
			description: 'Tier above the current one; null at the highest tier',
		}),
		verifiedEmail: z.boolean().meta({
			description: 'An owner of the organization has a verified email address',
		}),
		lifetimeDepositMicroUsd: z.string().meta({
			description:
				'Confirmed USDC deposits of the organization in total, micro-USD, as a decimal string',
		}),
		trailingDepositMicroUsd: z.string().meta({
			description:
				'Confirmed USDC deposits of the organization in the trailing window, micro-USD, as a decimal string',
		}),
		trailingWindowDays: z
			.int()
			.meta({ description: 'Days the trailing deposit window covers' }),
		tiers: z.array(quotaTierSchema),
	})
);

export type OrganizationQuotaTierDto = z.input<
	typeof organizationQuotaTierSchema
>;
