/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { semver } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	basisPoints,
	nonnegativeInt32,
	positiveInt32,
} from '../../common/dto/fields/number.field';
import { QUOTA_TIERS_MAXIMUM } from '../../organization/constants/organization-quota-tier.constants';
import { quotaTierSchema } from '../../organization/dto/quota-tier.dto';
import { SETTING_DESCRIPTIONS } from '../constants/setting-descriptions.constants';
import { abuseEnforcementModeSchema } from '../enums/abuse-enforcement-mode.enum';
import { drainingModeSchema } from '../enums/draining-mode.enum';
import { signupModeSchema } from '../enums/signup-mode.enum';

export const updateSettingsSchema = contract(
	'UpdateSettings',
	z
		.strictObject({
			signupMode: signupModeSchema,
			maxCpuPerWorkload: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.maxCpuPerWorkload,
			}),
			maxMemoryPerWorkload: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.maxMemoryPerWorkload,
			}),
			maxDiskPerWorkload: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.maxDiskPerWorkload,
			}),
			minimumMachineReleaseVersion: semver.nullable().meta({
				description: SETTING_DESCRIPTIONS.minimumMachineReleaseVersion,
			}),
			listingMinimumDownlinkMbps: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.listingMinimumDownlinkMbps,
			}),
			listingMinimumUplinkMbps: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.listingMinimumUplinkMbps,
			}),
			listingMinimumDiskRandomReadIops: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.listingMinimumDiskRandomReadIops,
			}),
			listingMinimumDiskSequentialMibps: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.listingMinimumDiskSequentialMibps,
			}),
			hostPayoutMinimumCents: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.hostPayoutMinimumCents,
			}),
			platformFeeBasisPoints: basisPoints(
				SETTING_DESCRIPTIONS.platformFeeBasisPoints
			),
			gpuPlatformFeeBasisPoints: basisPoints(
				SETTING_DESCRIPTIONS.gpuPlatformFeeBasisPoints
			),
			minimumDepositCents: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.minimumDepositCents,
			}),
			quotaTiers: z
				.array(quotaTierSchema)
				.nonempty()
				.max(QUOTA_TIERS_MAXIMUM)
				.meta({
					description:
						'Quota tiers numbered from 1 without gaps; existing organizations are re-evaluated on the next sweep',
				}),
			storageMicroUsdPerGibMonth: nonnegativeInt32.meta({
				description: SETTING_DESCRIPTIONS.storageMicroUsdPerGibMonth,
			}),
			storageCapGibDefault: positiveInt32.meta({
				description: SETTING_DESCRIPTIONS.storageCapGibDefault,
			}),
			abuseEnforcementMode: abuseEnforcementModeSchema,
		})
		.partial()
);

export type UpdateSettingsDto = z.output<typeof updateSettingsSchema>;

export const setMaintenanceModeSchema = contract(
	'SetMaintenanceMode',
	z.strictObject({
		enabled: z
			.boolean()
			.meta({ description: 'Answer non-admin requests with 503' }),
	})
);

export type SetMaintenanceModeDto = z.output<typeof setMaintenanceModeSchema>;

export const setDrainingPolicySchema = contract(
	'SetDrainingPolicy',
	z.strictObject({
		mode: drainingModeSchema,
		force: z
			.boolean()
			.meta({ description: 'Stop running sandboxes so drains converge' }),
	})
);

export type SetDrainingPolicyDto = z.output<typeof setDrainingPolicySchema>;
