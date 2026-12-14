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
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';

export type AbuseCaseOwner = Pick<
	AbuseCase,
	'sandboxId' | 'organizationId' | 'machineId'
>;

export interface LockedAbuseCase {
	abuseCase: AbuseCase;
	opened: boolean;
}

export async function lockOrOpenAbuseCase(
	manager: EntityManager,
	owner: AbuseCaseOwner,
	now: Date
): Promise<LockedAbuseCase> {
	await lockAdvisoryKey(manager, owner.sandboxId, ABUSE_CASE_LOCK_NAMESPACE);
	const open = await manager.findOne(
		AbuseCase,
		{ sandboxId: owner.sandboxId, status: { $ne: AbuseCaseStatus.RESOLVED } },
		{ lockMode: LockMode.PESSIMISTIC_WRITE }
	);
	if (open) {
		return { abuseCase: open, opened: false };
	}
	const opened = manager.create(AbuseCase, {
		id: randomUUID(),
		sandboxId: owner.sandboxId,
		organizationId: owner.organizationId,
		machineId: owner.machineId,
		status: AbuseCaseStatus.OBSERVED,
		findings: {},
		firstSeenAt: now,
		lastSeenAt: now,
	});
	return { abuseCase: opened, opened: true };
}
