/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM } from '@snapflow/schemas/settings/constants/settings.constants';
import * as z from 'zod';
import { flag } from '../../common/dto/fields/boolean.field';
import { basisPoints, integer } from '../../common/dto/fields/number.field';
import { quotaTierSchema } from '../../organization/dto/quota-tier.dto';
import { SETTING_DESCRIPTIONS } from '../constants/setting-descriptions.constants';
import { abuseEnforcementModeSchema } from '../enums/abuse-enforcement-mode.enum';
import { drainingModeSchema } from '../enums/draining-mode.enum';
import { signupModeSchema } from '../enums/signup-mode.enum';
import type { SettingsSnapshot } from '../types/settings.types';

function nullableText(description: string) {
	return z.string().nullable().meta({ description });
}

export const settingsSchema = contract(
	'Settings',
	z.object({
		signupMode: signupModeSchema,
		defaultSnapshot: nullableText(
			'Image every installation imports as its default snapshot'
		),
		sandboxDefaultLimitedNetworkEgress: flag(
			SETTING_DESCRIPTIONS.sandboxDefaultLimitedNetworkEgress
		),
		maxCpuPerSandbox: integer(SETTING_DESCRIPTIONS.maxCpuPerSandbox),
		maxMemoryPerSandbox: integer(SETTING_DESCRIPTIONS.maxMemoryPerSandbox),
		maxDiskPerSandbox: integer(SETTING_DESCRIPTIONS.maxDiskPerSandbox),
		machineGuestRegistryUrl: nullableText(
			SETTING_DESCRIPTIONS.machineGuestRegistryUrl
		),
		machineDesktopEnabled: flag(SETTING_DESCRIPTIONS.machineDesktopEnabled),
		machineSerialConsoleEnabled: flag(
			SETTING_DESCRIPTIONS.machineSerialConsoleEnabled
		),
		minimumMachineReleaseVersion: nullableText(
			`${SETTING_DESCRIPTIONS.minimumMachineReleaseVersion}; older machines stop taking sandboxes until they update`
		),
		publicIngressEnabled: flag(SETTING_DESCRIPTIONS.publicIngressEnabled),
		priceLockDays: integer(SETTING_DESCRIPTIONS.priceLockDays),
		startWaitMinutes: integer(SETTING_DESCRIPTIONS.startWaitMinutes),
		exposureCeilingProbationaryCents: integer(
			SETTING_DESCRIPTIONS.exposureCeilingProbationaryCents
		),
		exposureCeilingEstablishedCents: integer(
			SETTING_DESCRIPTIONS.exposureCeilingEstablishedCents
		),
		exposureCeilingHostCents: integer(
			SETTING_DESCRIPTIONS.exposureCeilingHostCents
		),
		listingMinimumDownlinkMbps: integer(
			SETTING_DESCRIPTIONS.listingMinimumDownlinkMbps
		),
		listingMinimumUplinkMbps: integer(
			SETTING_DESCRIPTIONS.listingMinimumUplinkMbps
		),
		listingMinimumDiskRandomReadIops: integer(
			SETTING_DESCRIPTIONS.listingMinimumDiskRandomReadIops
		),
		listingMinimumDiskSequentialMibps: integer(
			SETTING_DESCRIPTIONS.listingMinimumDiskSequentialMibps
		),
		verifiedMinimumListedDays: integer(
			SETTING_DESCRIPTIONS.verifiedMinimumListedDays
		),
		verifiedMinimumUptimeBasisPoints: basisPoints(
			SETTING_DESCRIPTIONS.verifiedMinimumUptimeBasisPoints
		),
		verifiedMinimumSpotChecks: integer(
			SETTING_DESCRIPTIONS.verifiedMinimumSpotChecks
		),
		spotCheckIntervalHoursCommunity: integer(
			SETTING_DESCRIPTIONS.spotCheckIntervalHoursCommunity
		),
		spotCheckIntervalHoursVerified: integer(
			SETTING_DESCRIPTIONS.spotCheckIntervalHoursVerified
		),
		spotCheckMonthlyBudgetCents: integer(
			SETTING_DESCRIPTIONS.spotCheckMonthlyBudgetCents
		),
		spotCheckToleranceBasisPoints: basisPoints(
			SETTING_DESCRIPTIONS.spotCheckToleranceBasisPoints
		),
		spotCheckOrganizationId: z.uuid().nullable().meta({
			description: SETTING_DESCRIPTIONS.spotCheckOrganizationId,
		}),
		settlementConfirmations: integer(
			'Blocks the settlement chain must build on an escrow event before Snapflow indexes it'
		),
		largeDepositConfirmations: integer(
			'Blocks the settlement chain must build on a large deposit before it counts as credit; deep enough for L1 finality'
		),
		largeDepositThresholdCents: integer(
			SETTING_DESCRIPTIONS.largeDepositThresholdCents
		),
		voucherIntervalSeconds: integer(
			SETTING_DESCRIPTIONS.voucherIntervalSeconds
		),
		voucherGraceIntervals: integer(SETTING_DESCRIPTIONS.voucherGraceIntervals),
		hostPayoutMinimumCents: integer(
			SETTING_DESCRIPTIONS.hostPayoutMinimumCents
		),
		minimumDepositCents: integer(SETTING_DESCRIPTIONS.minimumDepositCents),
		delegatedSignerMinimumHourlyCapCents: integer(
			SETTING_DESCRIPTIONS.delegatedSignerMinimumHourlyCapCents
		),
		fundsStopMarginMinutes: integer(
			SETTING_DESCRIPTIONS.fundsStopMarginMinutes
		),
		quotaTiers: z.array(quotaTierSchema).meta({
			description:
				'Quota tiers organizations earn from a verified email and confirmed USDC deposits; the highest tier needs deposits in the trailing window',
		}),
		relayFeeMarginBasisPoints: integer(
			SETTING_DESCRIPTIONS.relayFeeMarginBasisPoints
		),
		walletFeeCapBasisPoints: integer(
			'The highest fee the relayer accepts for a passkey wallet transaction, in basis points of what its gas costs at live prices; a lower fee than that cost is always refused'
		),
		storageMicroUsdPerGibMonth: integer(
			SETTING_DESCRIPTIONS.storageMicroUsdPerGibMonth
		),
		storageCapGibDefault: integer(SETTING_DESCRIPTIONS.storageCapGibDefault),
		sandboxUploadBandwidthLimitMbps: integer(
			SETTING_DESCRIPTIONS.sandboxUploadBandwidthLimitMbps
		),
		sandboxDownloadBandwidthLimitMbps: integer(
			SETTING_DESCRIPTIONS.sandboxDownloadBandwidthLimitMbps
		),
		sandboxBurstMib: integer(SETTING_DESCRIPTIONS.sandboxBurstMib),
		sandboxPacketsPerSecondLimit: integer(
			SETTING_DESCRIPTIONS.sandboxPacketsPerSecondLimit
		),
		sandboxNewConnectionsPerSecond: integer(
			SETTING_DESCRIPTIONS.sandboxNewConnectionsPerSecond
		),
		sandboxMaxConnections: integer(SETTING_DESCRIPTIONS.sandboxMaxConnections),
		sandboxMachineLinkShareBasisPoints: integer(
			SETTING_DESCRIPTIONS.sandboxMachineLinkShareBasisPoints
		),
		abuseEnforcementMode: abuseEnforcementModeSchema,
		archiveAfterStoppedDaysDefault: integer(
			SETTING_DESCRIPTIONS.archiveAfterStoppedDaysDefault
		),
		archiveAfterMachineOfflineMinutes: integer(
			SETTING_DESCRIPTIONS.archiveAfterMachineOfflineMinutes
		),
		edgeTrustedHttpProxyCidrs: z
			.array(z.string())
			.max(EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM)
			.meta({
				description: SETTING_DESCRIPTIONS.edgeTrustedHttpProxyCidrs,
			}),
		maintenanceMode: flag('API requests answer 503 and scheduled jobs stop'),
		drainingMode: drainingModeSchema,
		drainingForce: flag('Drain machines even when sandboxes cannot move'),
		resourceVersion: integer('Send as If-Match when updating the settings'),
		updatedBy: z.uuid().nullable(),
		updatedAt: z.iso.datetime(),
	})
);

export type SettingsDto = z.input<typeof settingsSchema>;

export function toSettingsDto(settings: SettingsSnapshot): SettingsDto {
	return { ...settings, updatedAt: settings.updatedAt.toISOString() };
}
