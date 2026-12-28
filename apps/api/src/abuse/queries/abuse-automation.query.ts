/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ABUSE_AUTOMATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	AbuseAutomaticStep,
	AUTOMATIC_STEP_LIMITS,
	AUTOMATIC_STEP_WINDOW_MILLISECONDS,
	REPEAT_ABUSE,
	THROTTLES_PER_DAY_BEFORE_PAUSE,
} from '../constants/abuse-automation.constants';
import { AbuseCase } from '../entities/abuse-case.entity';

const STEP_COLUMN = {
	[AbuseAutomaticStep.THROTTLE]: 'throttledAt',
	[AbuseAutomaticStep.PAUSE]: 'suspendedAt',
} as const satisfies Record<AbuseAutomaticStep, keyof AbuseCase>;

const runningOrganizationsSql = `SELECT count(DISTINCT "organizationId")
	FROM workload WHERE state = ?::workload_state_enum`;

function stepUsageSql(column: string): string {
	return `SELECT
		(SELECT count(DISTINCT "organizationId") FROM abuse_case
			WHERE "${column}" > ? AND "organizationId" <> ?)::integer AS overall,
		(SELECT count(DISTINCT "organizationId") FROM abuse_case
			WHERE "${column}" > ? AND "organizationId" <> ? AND "machineId" = ?)::integer AS "onMachine",
		(${runningOrganizationsSql})::integer AS running`;
}

function reachedLimitsSql(column: string): string {
	return `SELECT
		(SELECT count(DISTINCT "organizationId") FROM abuse_case WHERE "${column}" > ?)::integer AS overall,
		(SELECT count(*) FROM (
			SELECT 1 FROM abuse_case
			WHERE "${column}" > ? AND "machineId" IS NOT NULL
			GROUP BY "machineId" HAVING count(DISTINCT "organizationId") >= ?
		) AS limited)::integer AS machines,
		(${runningOrganizationsSql})::integer AS running`;
}

const REPEATED_ABUSE_SQL = `SELECT
		count(DISTINCT date_trunc('day', abuse_case."suspendedAt" AT TIME ZONE 'UTC'))::integer AS "incidentDays",
		count(*) FILTER (WHERE abuse_case."suspendedAt" > ?)::integer AS "workloadsToday",
		count(DISTINCT machine."organizationId")::integer AS hosts
	FROM abuse_case
	LEFT JOIN machine ON machine.id = abuse_case."machineId"
	WHERE abuse_case."organizationId" = ?
	  AND abuse_case."suspendedAt" > ?
	  AND abuse_case."suspendedAt" <= ?
	  AND abuse_case."resolvedBy" IS NULL`;

function overallLimit(step: AbuseAutomaticStep, running: number): number {
	const { minimumOverall, shareOfRunningOrganizations } =
		AUTOMATIC_STEP_LIMITS[step];
	return Math.max(
		minimumOverall,
		Math.ceil(running * shareOfRunningOrganizations)
	);
}

function windowStart(now: Date): Date {
	return new Date(now.getTime() - AUTOMATIC_STEP_WINDOW_MILLISECONDS);
}

export async function automaticStepAllowed(
	manager: EntityManager,
	step: AbuseAutomaticStep,
	{
		organizationId,
		machineId,
	}: Pick<AbuseCase, 'organizationId'> & { machineId: string },
	now: Date
): Promise<boolean> {
	await lockAdvisoryKey(manager, step, ABUSE_AUTOMATION_LOCK_NAMESPACE);
	const since = windowStart(now);
	const [usage] = await manager.execute<
		{ overall: number; onMachine: number; running: number }[]
	>(stepUsageSql(STEP_COLUMN[step]), [
		since,
		organizationId,
		since,
		organizationId,
		machineId,
		WorkloadState.STARTED,
	]);
	return (
		usage !== undefined &&
		usage.onMachine < AUTOMATIC_STEP_LIMITS[step].perMachine &&
		usage.overall < overallLimit(step, usage.running)
	);
}

export async function reachedAutomationLimits(
	manager: EntityManager,
	now: Date
): Promise<number> {
	const since = windowStart(now);
	const reached = await Promise.all(
		Object.values(AbuseAutomaticStep).map(async (step) => {
			const [usage] = await manager.execute<
				{ overall: number; machines: number; running: number }[]
			>(reachedLimitsSql(STEP_COLUMN[step]), [
				since,
				since,
				AUTOMATIC_STEP_LIMITS[step].perMachine,
				WorkloadState.STARTED,
			]);
			if (!usage) return 0;
			const overallReached =
				usage.overall >= overallLimit(step, usage.running) ? 1 : 0;
			return usage.machines + overallReached;
		})
	);
	return reached.reduce((total, count) => total + count, 0);
}

export async function throttledRepeatedly(
	manager: EntityManager,
	{ ownerKind, ownerId }: Pick<AbuseCase, 'ownerKind' | 'ownerId'>,
	now: Date
): Promise<boolean> {
	const throttles = await manager.count(AbuseCase, {
		ownerKind,
		ownerId,
		throttledAt: { $gt: windowStart(now) },
	});
	return throttles >= THROTTLES_PER_DAY_BEFORE_PAUSE;
}

export interface RepeatedAbuse {
	incidentDays: number;
	workloadsToday: number;
	hosts: number;
}

export async function repeatedAbuse(
	manager: EntityManager,
	organizationId: string,
	until: Date
): Promise<RepeatedAbuse> {
	const [row] = await manager.execute<RepeatedAbuse[]>(REPEATED_ABUSE_SQL, [
		windowStart(until),
		organizationId,
		new Date(until.getTime() - REPEAT_ABUSE.windowMilliseconds),
		until,
	]);
	return row ?? { incidentDays: 0, workloadsToday: 0, hosts: 0 };
}
