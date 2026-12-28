/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { PLACEMENT_POLICY_COUNTRY_LIMIT } from '@snapflow/schemas/project/constants/project-placement-policy.constants';
import * as z from 'zod';
import { isCountryCode } from '../../../location/utils/location-constraint.util';

const PLACEMENT_POLICY_DESCRIPTIONS = {
	allowedCountries:
		'ISO 3166-1 alpha-2 countries every workload of the project must run in; empty allows any country',
	verifiedOnly:
		"Run the project's workloads only on machines with the Verified badge",
} as const;

const countryCode = z.string().toUpperCase().refine(isCountryCode, {
	error: 'Must be an ISO 3166-1 alpha-2 country code (e.g. DE)',
});

export const placementPolicyInputSchema = contract(
	'ProjectPlacementPolicyInput',
	z.strictObject({
		allowedCountries: z
			.array(countryCode)
			.max(PLACEMENT_POLICY_COUNTRY_LIMIT)
			.default([])
			.transform((countries) => [...new Set(countries)].sort())
			.meta({
				example: ['DE', 'FR'],
				description: PLACEMENT_POLICY_DESCRIPTIONS.allowedCountries,
			}),
		verifiedOnly: z
			.boolean()
			.default(false)
			.meta({ description: PLACEMENT_POLICY_DESCRIPTIONS.verifiedOnly }),
	})
);

export type PlacementPolicy = z.output<typeof placementPolicyInputSchema>;

export const placementPolicySchema = contract(
	'ProjectPlacementPolicy',
	z.object({
		allowedCountries: z
			.array(z.string())
			.meta({ description: PLACEMENT_POLICY_DESCRIPTIONS.allowedCountries }),
		verifiedOnly: z
			.boolean()
			.meta({ description: PLACEMENT_POLICY_DESCRIPTIONS.verifiedOnly }),
	})
);

export const DEFAULT_PLACEMENT_POLICY: PlacementPolicy =
	placementPolicyInputSchema.parse({});
