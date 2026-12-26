/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { BYTES_PER_MIB } from '@snapflow/schemas/common/constants/byte.constants';
import {
	MINUTES_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { minBigInt } from '../../common/utils/fixed-point.util';
import { addMinutes } from '../../common/utils/time.util';
import {
	MACHINE_EVACUATION_MINIMUM_UPLOAD_MIB_PER_SECOND,
	MACHINE_EVACUATION_STALL_WINDOWS_PER_CAP,
} from '../../config/constants/machine-evacuation.constants';
import type { ConfirmedCase } from '../../settlement/queries/sanctions/service-stopping-cases.query';
import type { Machine } from '../entities/machine.entity';
import type { MachineRevocation } from '../entities/machine-revocation.entity';
import { MachineRevocationState } from '../enums/machine-revocation-state.enum';
import { evacuationRemaining } from '../queries/machine-evacuation.query';

export interface EvacuationLimits {
	stallMinutes: number;
	maxHours: number;
}

export const EvacuationEnd = {
	EVACUATED: 'evacuated',
	STALLED: 'stalled',
	CAPPED: 'capped',
} as const;

export type EvacuationEnd = (typeof EvacuationEnd)[keyof typeof EvacuationEnd];

const MINIMUM_UPLOAD_BYTES_PER_MINUTE =
	BigInt(MACHINE_EVACUATION_MINIMUM_UPLOAD_MIB_PER_SECOND) *
	BigInt(BYTES_PER_MIB) *
	BigInt(SECONDS_PER_MINUTE);

function later(first: Date, second: Date): Date {
	return first > second ? first : second;
}

function cappedAt(
	{ startedAt }: Pick<MachineRevocation, 'startedAt'>,
	{ maxHours }: Pick<EvacuationLimits, 'maxHours'>
): Date {
	return addMinutes(startedAt, maxHours * MINUTES_PER_HOUR);
}

function longestStallWindowMinutes({
	maxHours,
}: Pick<EvacuationLimits, 'maxHours'>): number {
	return Math.floor(
		(maxHours * MINUTES_PER_HOUR) / MACHINE_EVACUATION_STALL_WINDOWS_PER_CAP
	);
}

function stallWindowMinutes(
	{ remainingBytes }: Pick<MachineRevocation, 'remainingBytes'>,
	limits: EvacuationLimits
): number {
	const longest = longestStallWindowMinutes(limits);
	const uploadMinutes =
		(BigInt(remainingBytes) + MINIMUM_UPLOAD_BYTES_PER_MINUTE - 1n) /
		MINIMUM_UPLOAD_BYTES_PER_MINUTE;
	return Math.min(
		limits.stallMinutes + Number(minBigInt(uploadMinutes, BigInt(longest))),
		longest
	);
}

function machineReachable(
	{ sessionExpiresAt }: Pick<Machine, 'sessionExpiresAt'>,
	now: Date
): boolean {
	return sessionExpiresAt !== null && sessionExpiresAt > now;
}

export async function advanceEvacuation(
	manager: EntityManager,
	revocation: MachineRevocation,
	machine: Pick<Machine, 'sessionExpiresAt'>,
	now: Date,
	limits: EvacuationLimits
): Promise<void> {
	const remaining = await evacuationRemaining(manager, revocation.machineId);
	const progressed =
		remaining.workloads < revocation.remainingWorkloads ||
		remaining.volumes < revocation.remainingVolumes;
	revocation.remainingWorkloads = remaining.workloads;
	revocation.remainingVolumes = remaining.volumes;
	revocation.remainingBytes = remaining.bytes.toString();
	if (progressed || !machineReachable(machine, now)) {
		revocation.progressAt = now;
	}
	const evacuated = remaining.workloads + remaining.volumes === 0;
	revocation.state = evacuated
		? MachineRevocationState.EVACUATED
		: MachineRevocationState.EVACUATING;
	if (evacuated || revocation.escalatedAt !== null) return;
	const window = stallWindowMinutes(revocation, limits);
	const stalled = addMinutes(revocation.progressAt, window) <= now;
	const lastChance = addMinutes(cappedAt(revocation, limits), -window) <= now;
	if (stalled || lastChance) {
		revocation.escalatedAt = now;
		revocation.progressAt = now;
	}
}

export function evacuationEnd(
	revocation: Pick<
		MachineRevocation,
		'state' | 'startedAt' | 'progressAt' | 'escalatedAt' | 'remainingBytes'
	>,
	now: Date,
	confirmed: ConfirmedCase,
	limits: EvacuationLimits
): EvacuationEnd | null {
	if (revocation.state === MachineRevocationState.EVACUATED) {
		return EvacuationEnd.EVACUATED;
	}
	if (cappedAt(revocation, limits) <= now) return EvacuationEnd.CAPPED;
	const stalledAt = addMinutes(
		later(revocation.progressAt, confirmed.since),
		stallWindowMinutes(revocation, limits)
	);
	return revocation.escalatedAt !== null && stalledAt <= now
		? EvacuationEnd.STALLED
		: null;
}
