/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { SERVICE_DATA_OPERATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import {
	type RunningDataOperation,
	runningDataOperations,
} from '../queries/data-operation.query';

export async function claimDatabaseDump(
	manager: EntityManager,
	serviceId: string,
	serviceBackupId: string
): Promise<boolean> {
	return claim(
		manager,
		serviceId,
		(running) =>
			running.kind !== DeploymentKind.BACKUP ||
			running.serviceBackupId === serviceBackupId
	);
}

export function claimServiceData(
	manager: EntityManager,
	serviceId: string
): Promise<boolean> {
	return claim(manager, serviceId, () => true);
}

async function claim(
	manager: EntityManager,
	serviceId: string,
	conflicts: (running: RunningDataOperation) => boolean
): Promise<boolean> {
	await lockAdvisoryKey(
		manager,
		serviceId,
		SERVICE_DATA_OPERATION_LOCK_NAMESPACE
	);
	const running = await runningDataOperations(manager, serviceId);
	return !running.some(conflicts);
}
