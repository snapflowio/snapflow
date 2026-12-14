/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	httpProtocolUrl,
	semver,
} from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM } from '@snapflow/schemas/settings/constants/settings.constants';
import * as z from 'zod';
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import { flag } from '../../common/dto/fields/boolean.field';
import { basisPoints, quantity } from '../../common/dto/fields/number.field';
import { QUOTA_TIERS_MAXIMUM } from '../../organization/constants/organization-quota-tier.constants';
import { archiveAfterStoppedDays } from '../../organization/dto/fields/archive-after-stopped-days.field';
import { quotaTierSchema } from '../../organization/dto/quota-tier.dto';
import { SETTING_DESCRIPTIONS } from '../constants/setting-descriptions.constants';
import {
	SANDBOX_BANDWIDTH_LIMIT_MBPS,
	SANDBOX_BURST_MIB,
	SANDBOX_MACHINE_LINK_SHARE_BASIS_POINTS,
	SANDBOX_MAX_CONNECTIONS,
	SANDBOX_NEW_CONNECTIONS_PER_SECOND,
	SANDBOX_PACKETS_PER_SECOND,
	SETTINGS_POSITIVE_MINIMUM,
} from '../constants/settings.constants';
import { abuseEnforcementModeSchema } from '../enums/abuse-enforcement-mode.enum';
import { drainingModeSchema } from '../enums/draining-mode.enum';
import { signupModeSchema } from '../enums/signup-mode.enum';

interface SettingBounds {
	readonly MINIMUM: number;
	readonly MAXIMUM: number;
}

function positiveQuantity(description: string) {
	return z.int().min(SETTINGS_POSITIVE_MINIMUM).meta({ description });
}

function boundedInteger(description: string, bounds: SettingBounds) {
	return z.int().min(bounds.MINIMUM).max(bounds.MAXIMUM).meta({ description });
}

function clearable<Schema extends z.ZodType>(
	schema: Schema,
	description: string
) {
	return schema.nullable().meta({ description });
}

export const updateSettingsSchema = contract(
	'UpdateSettings',
	z
		.strictObject({
			signupMode: signupModeSchema,
			sandboxDefaultLimitedNetworkEgress: flag(
				SETTING_DESCRIPTIONS.sandboxDefaultLimitedNetworkEgress
			),
			maxCpuPerSandbox: quantity(SETTING_DESCRIPTIONS.maxCpuPerSandbox),
			maxMemoryPerSandbox: quantity(SETTING_DESCRIPTIONS.maxMemoryPerSandbox),
			maxDiskPerSandbox: quantity(SETTING_DESCRIPTIONS.maxDiskPerSandbox),
			machineGuestRegistryUrl: clearable(
				httpProtocolUrl,
				SETTING_DESCRIPTIONS.machineGuestRegistryUrl
			),
			machineDesktopEnabled: flag(SETTING_DESCRIPTIONS.machineDesktopEnabled),
			machineSerialConsoleEnabled: flag(
				SETTING_DESCRIPTIONS.machineSerialConsoleEnabled
			),
			minimumMachineReleaseVersion: clearable(
				semver,
				SETTING_DESCRIPTIONS.minimumMachineReleaseVersion
			),
			publicIngressEnabled: flag(SETTING_DESCRIPTIONS.publicIngressEnabled),
			priceLockDays: positiveQuantity(SETTING_DESCRIPTIONS.priceLockDays),
			startWaitMinutes: positiveQuantity(SETTING_DESCRIPTIONS.startWaitMinutes),
			exposureCeilingProbationaryCents: positiveQuantity(
				SETTING_DESCRIPTIONS.exposureCeilingProbationaryCents
			),
			exposureCeilingEstablishedCents: positiveQuantity(
				SETTING_DESCRIPTIONS.exposureCeilingEstablishedCents
			),
			exposureCeilingHostCents: positiveQuantity(
				SETTING_DESCRIPTIONS.exposureCeilingHostCents
			),
			listingMinimumDownlinkMbps: quantity(
				SETTING_DESCRIPTIONS.listingMinimumDownlinkMbps
			),
			listingMinimumUplinkMbps: quantity(
				SETTING_DESCRIPTIONS.listingMinimumUplinkMbps
			),
			listingMinimumDiskRandomReadIops: quantity(
				SETTING_DESCRIPTIONS.listingMinimumDiskRandomReadIops
			),
			listingMinimumDiskSequentialMibps: quantity(
				SETTING_DESCRIPTIONS.listingMinimumDiskSequentialMibps
			),
			verifiedMinimumListedDays: quantity(
				SETTING_DESCRIPTIONS.verifiedMinimumListedDays
			),
			verifiedMinimumUptimeBasisPoints: basisPoints(
				SETTING_DESCRIPTIONS.verifiedMinimumUptimeBasisPoints
			),
			verifiedMinimumSpotChecks: quantity(
				SETTING_DESCRIPTIONS.verifiedMinimumSpotChecks
			),
			spotCheckIntervalHoursCommunity: quantity(
				SETTING_DESCRIPTIONS.spotCheckIntervalHoursCommunity
			),
			spotCheckIntervalHoursVerified: quantity(
				SETTING_DESCRIPTIONS.spotCheckIntervalHoursVerified
			),
			spotCheckMonthlyBudgetCents: quantity(
				SETTING_DESCRIPTIONS.spotCheckMonthlyBudgetCents
			),
			spotCheckToleranceBasisPoints: basisPoints(
				SETTING_DESCRIPTIONS.spotCheckToleranceBasisPoints
			),
			spotCheckOrganizationId: clearable(
				z.uuid(),
				SETTING_DESCRIPTIONS.spotCheckOrganizationId
			),
			settlementConfirmationSeconds: positiveQuantity(
				"Seconds of blocks the settlement chain must build on an escrow event before Snapflow indexes it, converted to blocks with the measured block time; deposits below largeDepositThresholdCents count as credit then, while withdrawals, claims and other movements also wait for the chain's safe block"
			),
			largeDepositConfirmationSeconds: positiveQuantity(
				"Seconds of blocks the settlement chain must build on a large deposit before it counts as credit, converted to blocks with the measured block time; large deposits also wait for the chain's finalized block"
			),
			largeDepositThresholdCents: quantity(
				SETTING_DESCRIPTIONS.largeDepositThresholdCents
			),
			voucherIntervalSeconds: positiveQuantity(
				SETTING_DESCRIPTIONS.voucherIntervalSeconds
			),
			voucherGraceIntervals: positiveQuantity(
				SETTING_DESCRIPTIONS.voucherGraceIntervals
			),
			hostPayoutMinimumCents: quantity(
				SETTING_DESCRIPTIONS.hostPayoutMinimumCents
			),
			minimumDepositCents: quantity(SETTING_DESCRIPTIONS.minimumDepositCents),
			delegatedSignerMinimumHourlyCapCents: positiveQuantity(
				SETTING_DESCRIPTIONS.delegatedSignerMinimumHourlyCapCents
			),
			fundsStopMarginMinutes: positiveQuantity(
				SETTING_DESCRIPTIONS.fundsStopMarginMinutes
			),
			quotaTiers: z
				.array(quotaTierSchema)
				.nonempty()
				.max(QUOTA_TIERS_MAXIMUM)
				.meta({
					description:
						'Quota tiers numbered from 1 without gaps; existing organizations are re-evaluated on the next sweep',
				}),
			relayFeeMarginBasisPoints: quantity(
				SETTING_DESCRIPTIONS.relayFeeMarginBasisPoints
			),
			walletFeeCapBasisPoints: positiveQuantity(
				`The highest fee the relayer accepts for a passkey wallet transaction, in basis points of what its gas costs at live prices; at least ${BASIS_POINTS_SCALE} plus the margin`
			),
			storageMicroUsdPerGibMonth: quantity(
				SETTING_DESCRIPTIONS.storageMicroUsdPerGibMonth
			),
			storageCapGibDefault: positiveQuantity(
				SETTING_DESCRIPTIONS.storageCapGibDefault
			),
			sandboxUploadBandwidthLimitMbps: boundedInteger(
				SETTING_DESCRIPTIONS.sandboxUploadBandwidthLimitMbps,
				SANDBOX_BANDWIDTH_LIMIT_MBPS
			),
			sandboxDownloadBandwidthLimitMbps: boundedInteger(
				SETTING_DESCRIPTIONS.sandboxDownloadBandwidthLimitMbps,
				SANDBOX_BANDWIDTH_LIMIT_MBPS
			),
			sandboxBurstMib: boundedInteger(
				SETTING_DESCRIPTIONS.sandboxBurstMib,
				SANDBOX_BURST_MIB
			),
			sandboxPacketsPerSecondLimit: boundedInteger(
				SETTING_DESCRIPTIONS.sandboxPacketsPerSecondLimit,
				SANDBOX_PACKETS_PER_SECOND
			),
			sandboxNewConnectionsPerSecond: boundedInteger(
				SETTING_DESCRIPTIONS.sandboxNewConnectionsPerSecond,
				SANDBOX_NEW_CONNECTIONS_PER_SECOND
			),
			sandboxMaxConnections: boundedInteger(
				SETTING_DESCRIPTIONS.sandboxMaxConnections,
				SANDBOX_MAX_CONNECTIONS
			),
			sandboxMachineLinkShareBasisPoints: boundedInteger(
				SETTING_DESCRIPTIONS.sandboxMachineLinkShareBasisPoints,
				SANDBOX_MACHINE_LINK_SHARE_BASIS_POINTS
			),
			abuseEnforcementMode: abuseEnforcementModeSchema,
			archiveAfterStoppedDaysDefault: archiveAfterStoppedDays.meta({
				description: SETTING_DESCRIPTIONS.archiveAfterStoppedDaysDefault,
			}),
			archiveAfterMachineOfflineMinutes: positiveQuantity(
				SETTING_DESCRIPTIONS.archiveAfterMachineOfflineMinutes
			),
			edgeTrustedHttpProxyCidrs: z
				.array(z.string())
				.max(EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM)
				.meta({
					description: `${SETTING_DESCRIPTIONS.edgeTrustedHttpProxyCidrs}; an empty list trusts none`,
				}),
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
