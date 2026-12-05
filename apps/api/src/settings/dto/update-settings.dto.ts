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
import { EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM } from '@snapflow/schemas/settings/constants/settings.constants';
import * as z from 'zod';
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import { REGISTRY_URL_PROTOCOL_PATTERN } from '../../docker-registry/constants/docker-registry-url.constants';
import { QUOTA_TIERS_MAXIMUM } from '../../organization/constants/organization-quota-tier.constants';
import { archiveAfterStoppedDays } from '../../organization/dto/fields/archive-after-stopped-days.field';
import { quotaTierSchema } from '../../organization/dto/quota-tier.dto';
import {
	SANDBOX_BANDWIDTH_LIMIT_MBPS,
	SANDBOX_BURST_MIB,
	SANDBOX_HOST_LINK_SHARE_BASIS_POINTS,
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

function quantity(description: string) {
	return z.int().nonnegative().optional().meta({ description });
}

function positiveQuantity(description: string) {
	return z
		.int()
		.min(SETTINGS_POSITIVE_MINIMUM)
		.optional()
		.meta({ description });
}

function boundedInteger(description: string, bounds: SettingBounds) {
	return z
		.int()
		.min(bounds.MINIMUM)
		.max(bounds.MAXIMUM)
		.optional()
		.meta({ description });
}

function basisPoints(description: string) {
	return z
		.int()
		.nonnegative()
		.max(BASIS_POINTS_SCALE)
		.optional()
		.meta({ description });
}

function flag(description: string) {
	return z.boolean().optional().meta({ description });
}

function clearable<Schema extends z.ZodType>(
	schema: Schema,
	description: string
) {
	return schema.nullable().optional().meta({ description });
}

export const updateSettingsSchema = contract(
	'UpdateSettings',
	z.strictObject({
		signupMode: signupModeSchema.optional(),
		defaultSnapshot: clearable(
			z.string().nonempty(),
			'Image imported as the default snapshot'
		),
		sandboxDefaultLimitedNetworkEgress: flag(
			'Limit network egress of new organizations'
		),
		maxCpuPerSandbox: quantity('vCPUs per sandbox'),
		maxMemoryPerSandbox: quantity('GiB of memory per sandbox'),
		maxDiskPerSandbox: quantity('GiB of disk per sandbox'),
		machineGuestRegistryUrl: clearable(
			z.url({ protocol: REGISTRY_URL_PROTOCOL_PATTERN }),
			'Registry machines pull guest images from'
		),
		machineDesktopEnabled: flag('Let sandboxes run the computer-use desktop'),
		machineSerialConsoleEnabled: flag('Let hosts attach to serial consoles'),
		minimumMachineReleaseVersion: clearable(
			semver,
			'Oldest Snapflow release machines may run'
		),
		publicIngressEnabled: flag('Allow public (unauthenticated) exposures'),
		priceLockDays: positiveQuantity(
			'Days before a price increase reaches a running sandbox that does not start again'
		),
		startWaitMinutes: positiveQuantity(
			'Minutes a sandbox start waits for its machine before it is withdrawn'
		),
		exposureCeilingProbationaryCents: positiveQuantity(
			'Exposure ceiling of a probationary machine, cents'
		),
		exposureCeilingEstablishedCents: positiveQuantity(
			'Exposure ceiling of an established machine, cents'
		),
		exposureCeilingHostCents: positiveQuantity(
			'Exposure ceiling of a host, cents'
		),
		listingMinimumDownlinkMbps: quantity(
			'Minimum downlink to list a machine, Mbps'
		),
		listingMinimumUplinkMbps: quantity(
			'Minimum uplink to list a machine, Mbps'
		),
		listingMinimumDiskRandomReadIops: quantity(
			'Minimum 4 KiB random read IOPS to list a machine'
		),
		listingMinimumDiskSequentialMibps: quantity(
			'Minimum sequential disk throughput to list a machine, MiB/s'
		),
		verifiedMinimumListedDays: quantity(
			'Days listed before a machine can be Verified'
		),
		verifiedMinimumUptimeBasisPoints: basisPoints(
			'30-day uptime a Verified machine needs, in basis points'
		),
		verifiedMinimumSpotChecks: quantity(
			'Passed spot checks in 30 days a Verified machine needs'
		),
		spotCheckIntervalHoursCommunity: quantity(
			'Mean hours between Community spot checks'
		),
		spotCheckIntervalHoursVerified: quantity(
			'Mean hours between Verified spot checks'
		),
		spotCheckMonthlyBudgetCents: quantity(
			'Monthly spot-check spend limit, cents'
		),
		spotCheckToleranceBasisPoints: basisPoints(
			'Allowed spot-check deviation from the benchmark, in basis points'
		),
		spotCheckOrganizationId: clearable(
			z.uuid(),
			'Organization that runs and pays for spot checks'
		),
		settlementConfirmations: positiveQuantity(
			"Blocks the settlement chain must build on an escrow event before Snapflow indexes it; events also wait for the chain's safe block"
		),
		largeDepositConfirmations: positiveQuantity(
			"Blocks the settlement chain must build on a large deposit before it counts as credit; large deposits also wait for the chain's finalized block"
		),
		largeDepositThresholdCents: quantity(
			'Deposits of at least this many cents wait for largeDepositConfirmations before they count as credit'
		),
		voucherIntervalSeconds: positiveQuantity(
			'Seconds between the escrow vouchers issued for each payment channel'
		),
		voucherGraceIntervals: positiveQuantity(
			'Voucher intervals a payment channel may go without a signed voucher covering its charges before its sandboxes count as unfunded'
		),
		hostPayoutMinimumCents: quantity(
			'Net earnings, in cents, after the relay fee, from which a machine is paid out; smaller amounts carry over and Snapflow claims them before any deadline'
		),
		minimumDepositCents: quantity(
			'Smallest escrow deposit a customer makes, cents'
		),
		delegatedSignerMinimumHourlyCapCents: positiveQuantity(
			"Lowest hourly spending limit suggested for a delegated voucher signer, cents; the suggestion is the larger of this and the running sandboxes' hourly price with headroom"
		),
		fundsStopMarginMinutes: positiveQuantity(
			"Minutes of usage kept in reserve: an organization's compute stops when its balance would not cover one accounting window plus this margin, and an API key's sandboxes stop when its remaining budget would not cover one funding check plus this margin"
		),
		quotaTiers: z
			.array(quotaTierSchema)
			.nonempty()
			.max(QUOTA_TIERS_MAXIMUM)
			.optional()
			.meta({
				description:
					'Quota tiers numbered from 1 without gaps; existing organizations are re-evaluated on the next sweep',
			}),
		relayFeeMarginBasisPoints: quantity(
			'What every USDC relay fee (passkey wallet transactions, host payouts, auto top-ups) adds to the gas it is estimated to cost at live prices, in basis points of that cost'
		),
		walletFeeCapBasisPoints: positiveQuantity(
			`The highest fee the relayer accepts for a passkey wallet transaction, in basis points of what its gas costs at live prices; at least ${BASIS_POINTS_SCALE} plus the margin`
		),
		storageMicroUsdPerGibMonth: quantity(
			'Snapflow storage rate per GiB-month of compressed stored bytes, micro-USD'
		),
		storageCapGibDefault: positiveQuantity(
			'Stored GiB an organization may keep in Snapflow storage unless an administrator set its own cap'
		),
		sandboxUploadBandwidthLimitMbps: boundedInteger(
			'Upload limit of every sandbox, Mbps, pushed to machines',
			SANDBOX_BANDWIDTH_LIMIT_MBPS
		),
		sandboxDownloadBandwidthLimitMbps: boundedInteger(
			'Download limit of every sandbox, Mbps, pushed to machines',
			SANDBOX_BANDWIDTH_LIMIT_MBPS
		),
		sandboxBurstMib: boundedInteger(
			'Traffic a sandbox may send or receive at full speed before its limits apply, MiB',
			SANDBOX_BURST_MIB
		),
		sandboxPacketsPerSecondLimit: boundedInteger(
			'Packets per second a sandbox may send',
			SANDBOX_PACKETS_PER_SECOND
		),
		sandboxNewConnectionsPerSecond: boundedInteger(
			'New outbound connections per second a sandbox may open',
			SANDBOX_NEW_CONNECTIONS_PER_SECOND
		),
		sandboxMaxConnections: boundedInteger(
			'Open connections a sandbox may hold',
			SANDBOX_MAX_CONNECTIONS
		),
		sandboxHostLinkShareBasisPoints: boundedInteger(
			"Share of a machine's measured links all of its sandboxes may use together, in basis points",
			SANDBOX_HOST_LINK_SHARE_BASIS_POINTS
		),
		abuseEnforcementMode: abuseEnforcementModeSchema.optional(),
		archiveAfterStoppedDaysDefault: archiveAfterStoppedDays.optional().meta({
			description:
				'Days a sandbox stays stopped on its machine before it is archived, unless its organization set its own',
		}),
		archiveAfterMachineOfflineMinutes: positiveQuantity(
			'Minutes a machine may stay offline before its stopped sandboxes are archived'
		),
		edgeTrustedHttpProxyCidrs: z
			.array(z.string())
			.max(EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM)
			.optional()
			.meta({
				description:
					"Proxy networks (address/prefix) in front of the edges whose forwarded client addresses the edges trust while Cloudflare's published networks are unavailable; an empty list trusts none",
			}),
	})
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
