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
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import { quotaTierSchema } from '../../organization/dto/quota-tier.dto';
import { abuseEnforcementModeSchema } from '../enums/abuse-enforcement-mode.enum';
import { drainingModeSchema } from '../enums/draining-mode.enum';
import { signupModeSchema } from '../enums/signup-mode.enum';
import type { SettingsSnapshot } from '../types/settings.types';

function integer(description: string) {
	return z.int().meta({ description });
}

function basisPoints(description: string) {
	return z.int().max(BASIS_POINTS_SCALE).meta({ description });
}

function nullableText(description: string) {
	return z.string().nullable().meta({ description });
}

function flag(description: string) {
	return z.boolean().meta({ description });
}

export const settingsSchema = contract(
	'Settings',
	z.object({
		signupMode: signupModeSchema,
		defaultSnapshot: nullableText(
			'Image every installation imports as its default snapshot'
		),
		sandboxDefaultLimitedNetworkEgress: flag(
			'Limit network egress of new organizations'
		),
		maxCpuPerSandbox: integer('vCPUs per sandbox'),
		maxMemoryPerSandbox: integer('GiB of memory per sandbox'),
		maxDiskPerSandbox: integer('GiB of disk per sandbox'),
		machineGuestRegistryUrl: nullableText(
			'Registry machines pull guest images from'
		),
		machineDesktopEnabled: flag('Let sandboxes run the computer-use desktop'),
		machineSerialConsoleEnabled: flag('Let hosts attach to serial consoles'),
		minimumMachineReleaseVersion: nullableText(
			'Oldest Snapflow release machines may run; older machines stop taking sandboxes until they update'
		),
		publicIngressEnabled: flag('Allow public (unauthenticated) exposures'),
		priceLockDays: integer(
			'Days before a price increase reaches a running sandbox that does not start again'
		),
		startWaitMinutes: integer(
			'Minutes a sandbox start waits for its machine before it is withdrawn'
		),
		exposureCeilingProbationaryCents: integer(
			'Exposure ceiling of a probationary machine, cents'
		),
		exposureCeilingEstablishedCents: integer(
			'Exposure ceiling of an established machine, cents'
		),
		exposureCeilingHostCents: integer('Exposure ceiling of a host, cents'),
		listingMinimumDownlinkMbps: integer(
			'Minimum downlink to list a machine, Mbps'
		),
		listingMinimumUplinkMbps: integer('Minimum uplink to list a machine, Mbps'),
		listingMinimumDiskRandomReadIops: integer(
			'Minimum 4 KiB random read IOPS to list a machine'
		),
		listingMinimumDiskSequentialMibps: integer(
			'Minimum sequential disk throughput to list a machine, MiB/s'
		),
		verifiedMinimumListedDays: integer(
			'Days listed before a machine can be Verified'
		),
		verifiedMinimumUptimeBasisPoints: basisPoints(
			'30-day uptime a Verified machine needs, in basis points'
		),
		verifiedMinimumSpotChecks: integer(
			'Passed spot checks in 30 days a Verified machine needs'
		),
		spotCheckIntervalHoursCommunity: integer(
			'Mean hours between Community spot checks'
		),
		spotCheckIntervalHoursVerified: integer(
			'Mean hours between Verified spot checks'
		),
		spotCheckMonthlyBudgetCents: integer(
			'Monthly spot-check spend limit, cents'
		),
		spotCheckToleranceBasisPoints: basisPoints(
			'Allowed spot-check deviation from the benchmark, in basis points'
		),
		spotCheckOrganizationId: z.uuid().nullable().meta({
			description: 'Organization that runs and pays for spot checks',
		}),
		settlementConfirmations: integer(
			'Blocks the settlement chain must build on an escrow event before Snapflow indexes it'
		),
		largeDepositConfirmations: integer(
			'Blocks the settlement chain must build on a large deposit before it counts as credit; deep enough for L1 finality'
		),
		largeDepositThresholdCents: integer(
			'Deposits of at least this many cents wait for largeDepositConfirmations before they count as credit'
		),
		voucherIntervalSeconds: integer(
			'Seconds between the escrow vouchers issued for each payment channel'
		),
		voucherGraceIntervals: integer(
			'Voucher intervals a payment channel may go without a signed voucher covering its charges before its sandboxes count as unfunded'
		),
		hostPayoutMinimumCents: integer(
			'Net earnings, in cents, after the relay fee, from which a machine is paid out; smaller amounts carry over and Snapflow claims them before any deadline'
		),
		minimumDepositCents: integer(
			'Smallest escrow deposit a customer makes, cents'
		),
		delegatedSignerMinimumHourlyCapCents: integer(
			"Lowest hourly spending limit suggested for a delegated voucher signer, cents; the suggestion is the larger of this and the running sandboxes' hourly price with headroom"
		),
		fundsStopMarginMinutes: integer(
			"Minutes of usage kept in reserve: an organization's compute stops when its balance would not cover one accounting window plus this margin, and an API key's sandboxes stop when its remaining budget would not cover one funding check plus this margin"
		),
		quotaTiers: z.array(quotaTierSchema).meta({
			description:
				'Quota tiers organizations earn from a verified email and confirmed USDC deposits; the highest tier needs deposits in the trailing window',
		}),
		relayFeeMarginBasisPoints: integer(
			'What every USDC relay fee (passkey wallet transactions, host payouts, auto top-ups) adds to the gas it is estimated to cost at live prices, in basis points of that cost'
		),
		walletFeeCapBasisPoints: integer(
			'The highest fee the relayer accepts for a passkey wallet transaction, in basis points of what its gas costs at live prices; a lower fee than that cost is always refused'
		),
		storageMicroUsdPerGibMonth: integer(
			'Snapflow storage rate per GiB-month of compressed stored bytes, micro-USD'
		),
		storageCapGibDefault: integer(
			'Stored GiB an organization may keep in Snapflow storage unless an administrator set its own cap'
		),
		sandboxUploadBandwidthLimitMbps: integer(
			'Upload limit of every sandbox, Mbps, pushed to machines'
		),
		sandboxDownloadBandwidthLimitMbps: integer(
			'Download limit of every sandbox, Mbps, pushed to machines'
		),
		sandboxBurstMib: integer(
			'Traffic a sandbox may send or receive at full speed before its limits apply, MiB'
		),
		sandboxPacketsPerSecondLimit: integer(
			'Packets per second a sandbox may send'
		),
		sandboxNewConnectionsPerSecond: integer(
			'New outbound connections per second a sandbox may open'
		),
		sandboxMaxConnections: integer('Open connections a sandbox may hold'),
		sandboxHostLinkShareBasisPoints: integer(
			"Share of a machine's measured links all of its sandboxes may use together, in basis points"
		),
		abuseEnforcementMode: abuseEnforcementModeSchema,
		archiveAfterStoppedDaysDefault: integer(
			'Days a sandbox stays stopped on its machine before it is archived, unless its organization set its own'
		),
		archiveAfterMachineOfflineMinutes: integer(
			'Minutes a machine may stay offline before its stopped sandboxes are archived'
		),
		edgeTrustedHttpProxyCidrs: z
			.array(z.string())
			.max(EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM)
			.meta({
				description:
					"Proxy networks (address/prefix) in front of the edges whose forwarded client addresses the edges trust while Cloudflare's published networks are unavailable",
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
