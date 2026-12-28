/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { AbuseEnforcementMode, SignupMode } from '@snapflow/api-client';
import { quantitySetting, type SettingsSection } from './setting-fields.ts';
import { SETTING_UNITS } from './setting-units.ts';
import { RELEASE_VERSION_FORMAT } from './settings-validators.ts';

const SIGNUP_MODE_LABEL = {
	[SignupMode.Open]: 'Open',
	[SignupMode.Waitlist]: 'Waitlist',
	[SignupMode.Closed]: 'Closed',
} as const satisfies Record<SignupMode, string>;

export const SIGNUP_SECTION: SettingsSection = {
	title: 'Sign-ups',
	note: 'Open lets anyone in. Waitlist creates accounts that wait for approval under Users. Closed turns new sign-ups away. People invited to an organization always get in.',
	fields: [
		{
			kind: 'choice',
			name: 'signupMode',
			label: 'New accounts',
			options: Object.values(SignupMode).map((mode) => ({
				label: SIGNUP_MODE_LABEL[mode],
				value: mode,
			})),
		},
	],
};

export const QUOTA_SECTION: SettingsSection = {
	title: 'Per-workload defaults',
	note: 'Per-workload limits organizations start with; quota tiers and custom quotas raise them.',
	fields: [
		quantitySetting(
			'maxCpuPerWorkload',
			'CPU per workload',
			SETTING_UNITS.vcpus
		),
		quantitySetting(
			'maxMemoryPerWorkload',
			'Memory per workload',
			SETTING_UNITS.gib
		),
		quantitySetting(
			'maxDiskPerWorkload',
			'Disk per workload',
			SETTING_UNITS.gib
		),
	],
};

export const FUNDING_SECTION: SettingsSection = {
	title: 'Funding',
	note: 'Applies to deposits after saving.',
	fields: [
		quantitySetting(
			'minimumDepositCents',
			'Minimum deposit',
			SETTING_UNITS.usdcCents
		),
	],
};

export const PRICING_SECTION: SettingsSection = {
	title: 'Pricing',
	note: 'Customers pay one Snapflow price: what Snapflow pays the host plus a platform fee: one for machine time, disks and volumes, a lower one for anything with a GPU. New prices apply to placements after saving; the storage rate applies from the next hourly sample.',
	fields: [
		quantitySetting(
			'platformFeeBasisPoints',
			'Platform fee',
			SETTING_UNITS.basisPoints
		),
		quantitySetting(
			'gpuPlatformFeeBasisPoints',
			'GPU platform fee',
			SETTING_UNITS.basisPoints
		),
		quantitySetting(
			'storageMicroUsdPerGibMonth',
			'Snapflow storage rate',
			SETTING_UNITS.microUsdcPerGibMonth
		),
		quantitySetting('storageCapGibDefault', 'Storage cap', SETTING_UNITS.gib),
	],
};

const ABUSE_ENFORCEMENT_LABEL = {
	[AbuseEnforcementMode.Observe]: 'Observe',
	[AbuseEnforcementMode.Enforce]: 'Enforce',
} as const satisfies Record<AbuseEnforcementMode, string>;

export const ABUSE_SECTION: SettingsSection = {
	title: 'Abuse enforcement',
	note: 'Machines apply changes on their next settings refresh. Observe counts over-limit traffic and abuse signals; enforce drops the traffic, slows down workloads whose abuse does not end and stops them if it goes on.',
	fields: [
		{
			kind: 'choice',
			name: 'abuseEnforcementMode',
			label: 'Abuse enforcement',
			options: Object.values(AbuseEnforcementMode).map((mode) => ({
				label: ABUSE_ENFORCEMENT_LABEL[mode],
				value: mode,
			})),
		},
	],
};

export const VERIFICATION_SECTION: SettingsSection = {
	title: 'Listing minimums',
	note: 'Tiers are re-evaluated on the next verification cycle.',
	fields: [
		quantitySetting(
			'listingMinimumDownlinkMbps',
			'Minimum downlink',
			SETTING_UNITS.mbps
		),
		quantitySetting(
			'listingMinimumUplinkMbps',
			'Minimum uplink',
			SETTING_UNITS.mbps
		),
		quantitySetting(
			'listingMinimumDiskRandomReadIops',
			'Minimum random read',
			SETTING_UNITS.iops
		),
		quantitySetting(
			'listingMinimumDiskSequentialMibps',
			'Minimum sequential disk',
			SETTING_UNITS.mibPerSecond
		),
	],
};

export const SETTLEMENT_SECTION: SettingsSection = {
	title: 'Settlement',
	note: 'Applies to the next automatic payout run after saving.',
	fields: [
		quantitySetting(
			'hostPayoutMinimumCents',
			'Automatic payout minimum',
			SETTING_UNITS.usdcCents
		),
	],
};

export const MACHINE_POLICY_SECTION: SettingsSection = {
	title: 'Machine policy',
	note: 'Machines pick up changes on their next policy refresh.',
	fields: [
		{
			kind: 'text',
			name: 'minimumMachineReleaseVersion',
			label: 'Minimum Snapflow release',
			optional: true,
			placeholder: '1.4.0',
			hint: 'Machines on an older release stop taking sandboxes and their hosts are told to update. Leave empty to allow any release.',
			format: RELEASE_VERSION_FORMAT,
		},
	],
};
