/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GuestCapability, WorkloadMode } from '@snapflow/api-client';
import {
	MINUTES_PER_DAY,
	MINUTES_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';
import { DEFAULT_SANDBOX_STOP_INTERVAL_MINUTES } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import * as z from 'zod';
import { wholeNumberText } from '#lib/utils/format.ts';

const DISABLED_AUTO_STOP_INTERVAL = 0;
const HALF_HOUR_MINUTES = 30;
const FOUR_HOURS_IN_MINUTES = 240;
const EIGHT_HOURS_IN_MINUTES = 480;
const THREE_DAYS_IN_MINUTES = 4320;
const SEVEN_DAYS_IN_MINUTES = 10_080;
const FOURTEEN_DAYS_IN_MINUTES = 20_160;
const THIRTY_DAYS_IN_MINUTES = 43_200;
export const UNSET_INTERVAL_MINUTES = -1;

export const AUTO_STOP_OPTIONS = [
	{
		label: `Default (${DEFAULT_SANDBOX_STOP_INTERVAL_MINUTES} minutes)`,
		value: '',
	},
	{ label: '30 minutes', value: String(HALF_HOUR_MINUTES) },
	{ label: '1 hour', value: String(MINUTES_PER_HOUR) },
	{ label: '4 hours', value: String(FOUR_HOURS_IN_MINUTES) },
	{ label: '8 hours', value: String(EIGHT_HOURS_IN_MINUTES) },
	{ label: 'Never', value: String(DISABLED_AUTO_STOP_INTERVAL) },
] as const;
export const AUTO_ARCHIVE_OPTIONS = [
	{ label: 'Organization setting', value: '' },
	{ label: '1 day', value: String(MINUTES_PER_DAY) },
	{ label: '3 days', value: String(THREE_DAYS_IN_MINUTES) },
	{ label: '14 days', value: String(FOURTEEN_DAYS_IN_MINUTES) },
	{ label: '30 days', value: String(THIRTY_DAYS_IN_MINUTES) },
] as const;
export const AUTO_DELETE_OPTIONS = [
	{ label: 'Never (default)', value: '' },
	{ label: '1 day after stopping', value: String(MINUTES_PER_DAY) },
	{ label: '7 days after stopping', value: String(SEVEN_DAYS_IN_MINUTES) },
	{ label: '30 days after stopping', value: String(THIRTY_DAYS_IN_MINUTES) },
] as const;
export const DEFAULT_SNAPSHOT_LABEL = 'Snapflow default image';
export const SANDBOX_MODE_LABELS: Readonly<Record<WorkloadMode, string>> = {
	[WorkloadMode.Ephemeral]: 'Temporary',
	[WorkloadMode.Standard]: 'Persistent',
};
export const MODE_OPTIONS = [
	{
		label: `${SANDBOX_MODE_LABELS[WorkloadMode.Ephemeral]}, deleted when stopped`,
		value: WorkloadMode.Ephemeral,
	},
	{
		label: `${SANDBOX_MODE_LABELS[WorkloadMode.Standard]}, can be stopped and resumed`,
		value: WorkloadMode.Standard,
	},
];

const SANDBOX_CAPABILITY_LABELS: Record<GuestCapability, string> = {
	[GuestCapability.Desktop]: 'Desktop',
	[GuestCapability.Docker]: 'Docker',
};
export const SANDBOX_CAPABILITY_OPTIONS = Object.values(GuestCapability).map(
	(capability) => ({
		label: SANDBOX_CAPABILITY_LABELS[capability],
		value: capability,
	})
);

interface IntervalTextOptions {
	label: string;
	optional?: boolean;
	allowUnset?: boolean;
}

export function intervalText({
	label,
	optional = false,
	allowUnset = false,
}: IntervalTextOptions): z.ZodType<string, string> {
	const minutes = wholeNumberText({
		optional,
		message: `Choose a listed ${label} duration or enter a whole number of minutes`,
	});
	return allowUnset
		? minutes.or(z.literal(String(UNSET_INTERVAL_MINUTES)))
		: minutes;
}
