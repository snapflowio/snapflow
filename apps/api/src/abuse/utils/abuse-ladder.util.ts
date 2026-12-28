/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import {
	ABUSE_SIGNAL_POLICY,
	AbuseAutomaticStep,
	SIGNAL_BREAK_MILLISECONDS,
	SIGNALS_CAUSED_BY_THROTTLE,
} from '../constants/abuse-automation.constants';
import type { MachineAbuseFindingDto } from '../dto/machine-abuse-report.dto';
import type { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';
import { AbuseSignalKind } from '../enums/abuse-signal-kind.enum';
import type { AbuseFindings } from '../types/abuse-finding.types';

export function mergeFindings(
	current: AbuseFindings,
	reported: readonly MachineAbuseFindingDto[],
	observedAt: Date
): AbuseFindings {
	const merged: AbuseFindings = { ...current };
	const lastSeenAt = observedAt.toISOString();
	for (const { kind, ...finding } of reported) {
		const previous = current[kind];
		const continues =
			previous !== undefined &&
			observedAt.getTime() - Date.parse(previous.lastSeenAt) <=
				SIGNAL_BREAK_MILLISECONDS;
		merged[kind] = {
			...finding,
			activeSince: continues ? previous.activeSince : lastSeenAt,
			lastSeenAt,
		};
	}
	return merged;
}

export function findingKinds(findings: AbuseFindings): AbuseSignalKind[] {
	return Object.values(AbuseSignalKind).filter((kind) => findings[kind]);
}

export const STOPPED_CASE_STATUSES: ReadonlySet<AbuseCaseStatus> = new Set([
	AbuseCaseStatus.SUSPENSION_PROPOSED,
	AbuseCaseStatus.SUSPENDED,
]);

export function isStoppedCaseStatus(status: AbuseCaseStatus): boolean {
	return STOPPED_CASE_STATUSES.has(status);
}

export function countedFindings(
	status: AbuseCaseStatus,
	reported: readonly MachineAbuseFindingDto[]
): MachineAbuseFindingDto[] {
	return reported.filter(
		({ kind }) =>
			status !== AbuseCaseStatus.THROTTLED ||
			!SIGNALS_CAUSED_BY_THROTTLE.has(kind)
	);
}

export function keepsCaseActive(
	status: AbuseCaseStatus,
	counted: readonly MachineAbuseFindingDto[]
): boolean {
	return (
		status !== AbuseCaseStatus.THROTTLED ||
		counted.some(({ kind }) => {
			const { throttleAfterMinutes, pauseAfterMinutes } =
				ABUSE_SIGNAL_POLICY[kind];
			return (
				throttleAfterMinutes !== undefined || pauseAfterMinutes !== undefined
			);
		})
	);
}

export function showsAttack(
	reported: readonly MachineAbuseFindingDto[]
): boolean {
	return reported.some(
		({ kind }) => ABUSE_SIGNAL_POLICY[kind].pauseAfterMinutes !== undefined
	);
}

export function automaticStep(
	{ status, findings }: Pick<AbuseCase, 'status' | 'findings'>,
	reported: readonly MachineAbuseFindingDto[],
	now: Date
): AbuseAutomaticStep | null {
	if (isStoppedCaseStatus(status)) return null;
	const due = reported.map(({ kind, severity }) => {
		const activeSince = findings[kind]?.activeSince;
		const activeMinutes = activeSince
			? (now.getTime() - Date.parse(activeSince)) / MILLISECONDS_PER_MINUTE
			: 0;
		const { throttleAfterMinutes, pauseAfterMinutes } =
			ABUSE_SIGNAL_POLICY[kind];
		return {
			pause:
				activeMinutes >=
				(pauseAfterMinutes?.[severity] ?? Number.POSITIVE_INFINITY),
			throttle:
				activeMinutes >= (throttleAfterMinutes ?? Number.POSITIVE_INFINITY),
		};
	});
	if (due.some(({ pause }) => pause)) return AbuseAutomaticStep.PAUSE;
	return status === AbuseCaseStatus.OBSERVED &&
		due.some(({ throttle }) => throttle)
		? AbuseAutomaticStep.THROTTLE
		: null;
}

export function quietCaseFilter(quietSince: Date) {
	return {
		status: { $in: [AbuseCaseStatus.OBSERVED, AbuseCaseStatus.THROTTLED] },
		manual: false,
		lastSeenAt: { $lt: quietSince },
	} satisfies FilterQuery<AbuseCase>;
}
