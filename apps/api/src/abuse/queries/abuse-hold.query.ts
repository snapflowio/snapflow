/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadAbuseHoldException } from '../../workload/exceptions/workload-abuse-hold.exception';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';
import { abuseCaseHolds } from '../utils/abuse-controls.util';
import type { AbuseCaseOwner } from './open-abuse-case.query';

export async function assertOwnerNotHeld(
	manager: EntityManager,
	{ ownerKind, ownerId }: AbuseCaseOwner
): Promise<void> {
	const abuseCase = await manager.findOne(AbuseCase, {
		ownerKind,
		ownerId,
		status: { $ne: AbuseCaseStatus.RESOLVED },
	});
	if (abuseCase && abuseCaseHolds(abuseCase)) {
		throw new WorkloadAbuseHoldException();
	}
}
