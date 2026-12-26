/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { ABUSE_CASE_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';

export type AbuseCaseOwner = Pick<AbuseCase, 'ownerKind' | 'ownerId'>;

export type AbuseCaseSubject = AbuseCaseOwner &
	Pick<AbuseCase, 'workloadId' | 'organizationId' | 'machineId'>;

export interface LockedAbuseCase {
	abuseCase: AbuseCase;
	opened: boolean;
}

export async function abuseCaseOwner(
	manager: EntityManager,
	workloadId: string
): Promise<AbuseCaseOwner> {
	const workload = await manager.findOne(
		Workload,
		{ id: workloadId },
		{ fields: ['ownerKind', 'ownerId'] }
	);
	return workload
		? { ownerKind: workload.ownerKind, ownerId: workload.ownerId }
		: { ownerKind: WorkloadOwnerKind.SANDBOX, ownerId: workloadId };
}

export async function lockOpenAbuseCase(
	manager: EntityManager,
	{ ownerKind, ownerId }: AbuseCaseOwner
): Promise<AbuseCase | null> {
	await lockAdvisoryKey(
		manager,
		`${ownerKind}:${ownerId}`,
		ABUSE_CASE_LOCK_NAMESPACE
	);
	return manager.findOne(
		AbuseCase,
		{ ownerKind, ownerId, status: { $ne: AbuseCaseStatus.RESOLVED } },
		{ lockMode: LockMode.PESSIMISTIC_WRITE }
	);
}

export async function lockOrOpenAbuseCase(
	manager: EntityManager,
	subject: AbuseCaseSubject,
	now: Date
): Promise<LockedAbuseCase> {
	const open = await lockOpenAbuseCase(manager, subject);
	if (open) {
		return { abuseCase: open, opened: false };
	}
	const opened = manager.create(AbuseCase, {
		id: randomUUID(),
		ownerKind: subject.ownerKind,
		ownerId: subject.ownerId,
		workloadId: subject.workloadId,
		organizationId: subject.organizationId,
		machineId: subject.machineId,
		status: AbuseCaseStatus.OBSERVED,
		findings: {},
		firstSeenAt: now,
		lastSeenAt: now,
	});
	return { abuseCase: opened, opened: true };
}
