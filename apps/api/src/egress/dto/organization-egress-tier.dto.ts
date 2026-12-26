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
import { egressTierSchema } from '../enums/egress-tier.enum';
import type { EgressPolicy, EgressTierState } from '../types/egress-tier.types';
import {
	egressMinimumCharged,
	egressTierLadder,
} from '../utils/egress-tier.util';

const bandwidthMbps = nullableInteger.meta({
	description:
		'Outbound rate of each workload in Mbit/s; null means only the machine limit applies',
});

export const egressTierLimitsSchema = contract(
	'EgressTierLimits',
	z.object({
		tier: egressTierSchema,
		bandwidthMbps,
		monthlyGib: nullableInteger.meta({
			description:
				'Outbound GiB per calendar month before the rate drops to overQuotaMbps; null means no monthly volume',
		}),
	})
);

export const organizationEgressTierSchema = contract(
	'OrganizationEgressTier',
	z.object({
		tier: egressTierSchema,
		automaticTier: egressTierSchema.meta({
			description:
				'Tier the organization earns on its own from its age, its charges and its abuse cases',
		}),
		override: egressTierSchema.nullable().meta({
			description:
				'Tier set by Snapflow staff that replaces the automatic tier; null when none is set',
		}),
		overrideSetAt: z.iso.datetime().nullable(),
		bandwidthMbps,
		overQuota: z.boolean().meta({
			description:
				'The organization sent its monthly volume, so its rate is overQuotaMbps until the month ends or the tier rises',
		}),
		overQuotaMbps: z.int(),
		monthStartedAt: z.iso.datetime().meta({
			description: 'Start of the calendar month the volume counts, in UTC',
		}),
		monthEgressBytes: z.string().meta({
			description:
				'Bytes the workloads of the organization sent this month, to the internet and in replies to visitors of its websites and ports, as a decimal string',
		}),
		chargedMicroUsd: z.string().meta({
			description:
				'Total charged to the organization, micro-USD, as a decimal string',
		}),
		trustedMinimumChargedMicroUsd: z.string().meta({
			description:
				'Charges, micro-USD, the organization needs before it can reach the trusted tier',
		}),
		trustedEligibleAt: z.iso.datetime().meta({
			description: 'When the organization is old enough for the trusted tier',
		}),
		openAbuseCase: z.boolean().meta({
			description:
				'An abuse case restricts a workload of the organization, which keeps it on the new tier',
		}),
		tiers: z.array(egressTierLimitsSchema),
	})
);

export type OrganizationEgressTierDto = z.input<
	typeof organizationEgressTierSchema
>;

export function toOrganizationEgressTierDto(
	state: EgressTierState,
	policy: EgressPolicy
): OrganizationEgressTierDto {
	const { standing } = state;
	return {
		tier: state.tier,
		automaticTier: state.automaticTier,
		override: standing.override,
		overrideSetAt: standing.overrideSetAt?.toISOString() ?? null,
		bandwidthMbps: state.bandwidthMbps,
		overQuota: state.overQuota,
		overQuotaMbps: policy.overQuotaMbps,
		monthStartedAt: state.monthStartedAt.toISOString(),
		monthEgressBytes: standing.monthEgressBytes.toString(),
		chargedMicroUsd: standing.chargedMicroUsd.toBigInt().toString(),
		trustedMinimumChargedMicroUsd: egressMinimumCharged(policy)
			.toBigInt()
			.toString(),
		trustedEligibleAt: state.trustedEligibleAt.toISOString(),
		openAbuseCase: standing.openAbuseCase,
		tiers: egressTierLadder(policy),
	};
}
