/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SettingsSnapshot } from '../types/settings.types';

export const SETTING_DESCRIPTIONS = {
	sandboxDefaultLimitedNetworkEgress:
		'Limit network egress of new organizations',
	maxCpuPerSandbox: 'vCPUs per sandbox',
	maxMemoryPerSandbox: 'GiB of memory per sandbox',
	maxDiskPerSandbox: 'GiB of disk per sandbox',
	machineGuestRegistryUrl: 'Registry machines pull guest images from',
	machineDesktopEnabled: 'Let sandboxes run the computer-use desktop',
	machineSerialConsoleEnabled: 'Let hosts attach to serial consoles',
	publicIngressEnabled: 'Allow public (unauthenticated) exposures',
	priceLockDays:
		'Days before a price increase reaches a running sandbox that does not start again',
	startWaitMinutes:
		'Minutes a sandbox start waits for its machine before it is withdrawn',
	exposureCeilingProbationaryCents:
		'Exposure ceiling of a probationary machine, cents',
	exposureCeilingEstablishedCents:
		'Exposure ceiling of an established machine, cents',
	exposureCeilingHostCents: 'Exposure ceiling of a host, cents',
	listingMinimumDownlinkMbps: 'Minimum downlink to list a machine, Mbps',
	listingMinimumUplinkMbps: 'Minimum uplink to list a machine, Mbps',
	listingMinimumDiskRandomReadIops:
		'Minimum 4 KiB random read IOPS to list a machine',
	listingMinimumDiskSequentialMibps:
		'Minimum sequential disk throughput to list a machine, MiB/s',
	verifiedMinimumListedDays: 'Days listed before a machine can be Verified',
	verifiedMinimumUptimeBasisPoints:
		'30-day uptime a Verified machine needs, in basis points',
	verifiedMinimumSpotChecks:
		'Passed spot checks in 30 days a Verified machine needs',
	spotCheckIntervalHoursCommunity: 'Mean hours between Community spot checks',
	spotCheckIntervalHoursVerified: 'Mean hours between Verified spot checks',
	spotCheckMonthlyBudgetCents: 'Monthly spot-check spend limit, cents',
	spotCheckToleranceBasisPoints:
		'Allowed spot-check deviation from the benchmark, in basis points',
	largeDepositThresholdCents:
		'Deposits of at least this many cents wait for largeDepositConfirmationSeconds and the finalized block before they count as credit',
	voucherIntervalSeconds:
		'Seconds between the escrow vouchers issued for each payment channel',
	voucherGraceIntervals:
		'Voucher intervals a payment channel may go without a signed voucher covering its charges before its sandboxes count as unfunded',
	hostPayoutMinimumCents:
		'Net earnings, in cents, after the relay fee, from which a machine is paid out; smaller amounts carry over and Snapflow claims them before any deadline',
	minimumDepositCents: 'Smallest escrow deposit a customer makes, cents',
	delegatedSignerMinimumHourlyCapCents:
		"Lowest hourly spending limit suggested for a delegated voucher signer, cents; the suggestion is the larger of this and the running sandboxes' hourly price with headroom",
	fundsStopMarginMinutes:
		"Minutes of usage kept in reserve: an organization's compute stops when its balance would not cover one accounting window plus this margin, and an API key's sandboxes stop when its remaining budget would not cover one funding check plus this margin",
	relayFeeMarginBasisPoints:
		'What every USDC relay fee (passkey wallet transactions, host payouts, auto top-ups) adds to the gas it is estimated to cost at live prices, in basis points of that cost',
	storageMicroUsdPerGibMonth:
		'Snapflow storage rate per GiB-month of compressed stored bytes, micro-USD',
	storageCapGibDefault:
		'Stored GiB an organization may keep in Snapflow storage unless an administrator set its own cap',
	sandboxUploadBandwidthLimitMbps:
		'Upload limit of every sandbox, Mbps, pushed to machines',
	sandboxDownloadBandwidthLimitMbps:
		'Download limit of every sandbox, Mbps, pushed to machines',
	sandboxBurstMib:
		'Traffic a sandbox may send or receive at full speed before its limits apply, MiB',
	sandboxPacketsPerSecondLimit: 'Packets per second a sandbox may send',
	sandboxNewConnectionsPerSecond:
		'New outbound connections per second a sandbox may open',
	sandboxMaxConnections: 'Open connections a sandbox may hold',
	sandboxMachineLinkShareBasisPoints:
		"Share of a machine's measured links all of its sandboxes may use together, in basis points",
	archiveAfterMachineOfflineMinutes:
		'Minutes a machine may stay offline before its stopped sandboxes are archived',
	spotCheckOrganizationId: 'Organization that runs and pays for spot checks',
	archiveAfterStoppedDaysDefault:
		'Days a sandbox stays stopped on its machine before it is archived, unless its organization set its own',
	minimumMachineReleaseVersion: 'Oldest Snapflow release machines may run',
	edgeTrustedHttpProxyCidrs:
		"Proxy networks (address/prefix) in front of the edges whose forwarded client addresses the edges trust while Cloudflare's published networks are unavailable",
} as const satisfies Partial<Record<keyof SettingsSnapshot, string>>;
