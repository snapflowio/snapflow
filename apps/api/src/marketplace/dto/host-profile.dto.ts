/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { HOST_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/host-profile.constants';
import * as z from 'zod';
import {
	nullableInteger,
	quantity,
} from '../../common/dto/fields/number.field';
import { machineTierSchema } from '../enums/machine-tier.enum';

const ASSESSED_BASIS_POINTS_DESCRIPTION =
	'Mean over the publicly listed machines that have been assessed, in basis points; null before any is';

const hostStatsSchema = contract(
	'HostStats',
	z.object({
		listedMachines: quantity(
			'Machines the host lists publicly in the marketplace'
		),
		uptimeBasisPoints: nullableInteger.meta({
			description: ASSESSED_BASIS_POINTS_DESCRIPTION,
		}),
		reliabilityBasisPoints: nullableInteger.meta({
			description: ASSESSED_BASIS_POINTS_DESCRIPTION,
		}),
		topTier: machineTierSchema.nullable().meta({
			description:
				'Highest benchmark tier among the publicly listed machines; null without one',
		}),
	})
);

export type HostStatsDto = z.input<typeof hostStatsSchema>;

export const hostProfileSchema = contract(
	'HostProfile',
	z.object({
		displayName: z.string().meta({
			description:
				"The name listings show for the host; the organization's name until the host sets one",
		}),
		description: z.string().nullable(),
		hostTermsVersion: z.string().nullable().meta({
			description:
				'Version of the host terms the organization accepted; null before any',
		}),
		stats: hostStatsSchema,
	})
);

export type HostProfileDto = z.input<typeof hostProfileSchema>;

export const updateHostProfileSchema = contract(
	'UpdateHostProfile',
	z.strictObject({
		displayName: safeDisplayString
			.min(HOST_PROFILE_LIMITS.DISPLAY_NAME_MIN_LENGTH)
			.max(HOST_PROFILE_LIMITS.DISPLAY_NAME_MAX_LENGTH)
			.meta({ example: 'Garage Compute' }),
		description: safeDisplayString
			.max(HOST_PROFILE_LIMITS.DESCRIPTION_MAX_LENGTH)
			.nullable()
			.optional()
			.meta({ description: 'A short description; null or omitted clears it' }),
	})
);

export type UpdateHostProfileDto = z.output<typeof updateHostProfileSchema>;
