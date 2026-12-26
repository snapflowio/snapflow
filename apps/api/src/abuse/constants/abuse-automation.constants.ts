/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_DAY,
	MILLISECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { AbuseSignalKind } from '../enums/abuse-signal-kind.enum';
import { AbuseSignalSeverity } from '../enums/abuse-signal-severity.enum';

export interface AbuseSignalPolicy {
	readonly throttleAfterMinutes?: number;
	readonly pauseAfterMinutes?: Readonly<Record<AbuseSignalSeverity, number>>;
}

const BLOCKED_ON_THE_MACHINE: AbuseSignalPolicy = {};

const AMBIGUOUS_LOAD: AbuseSignalPolicy = { throttleAfterMinutes: 10 };

const ATTACK: AbuseSignalPolicy = {
	throttleAfterMinutes: 5,
	pauseAfterMinutes: {
		[AbuseSignalSeverity.SOFT]: 60,
		[AbuseSignalSeverity.HARD]: 15,
	},
};

const MINING_PROTOCOL: AbuseSignalPolicy = {
	pauseAfterMinutes: {
		[AbuseSignalSeverity.SOFT]: 10,
		[AbuseSignalSeverity.HARD]: 10,
	},
};

export const ABUSE_SIGNAL_POLICY: Readonly<
	Record<AbuseSignalKind, AbuseSignalPolicy>
> = {
	[AbuseSignalKind.MINING_POOL_DNS]: BLOCKED_ON_THE_MACHINE,
	[AbuseSignalKind.MINING_POOL_CONNECTION]: BLOCKED_ON_THE_MACHINE,
	[AbuseSignalKind.SMTP_ATTEMPTS]: BLOCKED_ON_THE_MACHINE,
	[AbuseSignalKind.DNS_FLOOD]: BLOCKED_ON_THE_MACHINE,
	[AbuseSignalKind.FAILED_CONNECTIONS]: BLOCKED_ON_THE_MACHINE,
	[AbuseSignalKind.MINING_PROFILE]: AMBIGUOUS_LOAD,
	[AbuseSignalKind.PROXY_RELAY]: AMBIGUOUS_LOAD,
	[AbuseSignalKind.CONNECTION_FLOOD]: AMBIGUOUS_LOAD,
	[AbuseSignalKind.PACKET_FLOOD]: AMBIGUOUS_LOAD,
	[AbuseSignalKind.HORIZONTAL_SCAN]: ATTACK,
	[AbuseSignalKind.VERTICAL_SCAN]: ATTACK,
	[AbuseSignalKind.BRUTE_FORCE]: ATTACK,
	[AbuseSignalKind.REFLECTION_ATTEMPTS]: ATTACK,
	[AbuseSignalKind.STRATUM_HANDSHAKE]: MINING_PROTOCOL,
};

export const SIGNALS_CAUSED_BY_THROTTLE: ReadonlySet<AbuseSignalKind> = new Set(
	[AbuseSignalKind.CONNECTION_FLOOD, AbuseSignalKind.PACKET_FLOOD]
);

const SIGNAL_BREAK_MINUTES = 3;

export const SIGNAL_BREAK_MILLISECONDS =
	SIGNAL_BREAK_MINUTES * MILLISECONDS_PER_MINUTE;

export const AbuseAutomaticStep = {
	THROTTLE: 'throttle',
	PAUSE: 'pause',
} as const;

export type AbuseAutomaticStep =
	(typeof AbuseAutomaticStep)[keyof typeof AbuseAutomaticStep];

export const AUTOMATIC_STEP_WINDOW_MILLISECONDS = MILLISECONDS_PER_DAY;

export const THROTTLES_PER_DAY_BEFORE_PAUSE = 3;

export interface AutomaticStepLimit {
	readonly perMachine: number;
	readonly minimumOverall: number;
	readonly shareOfRunningOrganizations: number;
}

export const AUTOMATIC_STEP_LIMITS: Readonly<
	Record<AbuseAutomaticStep, AutomaticStepLimit>
> = {
	[AbuseAutomaticStep.THROTTLE]: {
		perMachine: 10,
		minimumOverall: 20,
		shareOfRunningOrganizations: 0.1,
	},
	[AbuseAutomaticStep.PAUSE]: {
		perMachine: 3,
		minimumOverall: 5,
		shareOfRunningOrganizations: 0.05,
	},
};

const REPEAT_ABUSE_WINDOW_DAYS = 30;

export const REPEAT_ABUSE = {
	windowMilliseconds: REPEAT_ABUSE_WINDOW_DAYS * MILLISECONDS_PER_DAY,
	suspensionIncidentDays: 3,
	suspensionWorkloadsPerDay: 10,
	suspensionMinimumHosts: 2,
	suspensionDays: 7,
	resumeWaitDaysByIncident: [0, 1, 7],
} as const;

export const ABUSE_AUTOMATION_NOTE = {
	PAUSED: 'Stopped automatically after the traffic did not end.',
	SUSPENSION_REASON:
		'Workloads of this organization were stopped for abuse repeatedly. The suspension ends by itself.',
	SUSPENDED: `Suspended automatically for ${REPEAT_ABUSE.suspensionDays} days: workloads were stopped for abuse repeatedly, on machines of different hosts.`,
} as const;
