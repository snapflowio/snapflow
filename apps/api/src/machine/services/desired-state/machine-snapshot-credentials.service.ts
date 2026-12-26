/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	PULL_ACTIONS,
	REGISTRY_TOKEN,
} from '../../../registry/constants/registry-token.constants';
import { MachineRegistryCredentialService } from '../../../registry/services/access/machine-registry-credential.service';
import { machineRegistry } from '../../../registry/utils/machine-registry.util';
import { repositoryAccess } from '../../../registry/utils/registry-token-scope.util';
import type { ImageRegistryCredentials } from '../../dto/contract/image-inventory.dto';
import type { MachineSession } from '../../entities/machine-session.entity';
import { MachineApiErrorCode } from '../../enums/machine-api-error-code.enum';
import { MachineSessionService } from '../connection/machine-session.service';
import { DesiredSnapshotSetService } from './desired-snapshot-set.service';

const UNREFERENCED_REGISTRY_MESSAGE =
	'No snapshot this machine should hold comes from this registry. Refresh the desired state before pulling.';

@Injectable()
export class MachineSnapshotCredentialsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineSessions: MachineSessionService,
		private readonly desiredSnapshots: DesiredSnapshotSetService,
		private readonly registryCredentials: MachineRegistryCredentialService
	) {}

	async deliver(
		machineId: string,
		session: MachineSession,
		registryId: string
	): Promise<ImageRegistryCredentials> {
		const refs = await this.entityManager.transactional(async (manager) => {
			const machine = await this.machineSessions.assertCurrent(
				manager,
				machineId,
				session.id,
				await databaseNow(manager)
			);
			const snapshots = await this.desiredSnapshots.forMachine(
				manager,
				machine,
				await this.desiredSnapshots.machineWorkloads(manager, machine.id)
			);
			return snapshots.flatMap(({ ref, registry }) =>
				registry?.registryId === registryId ? [ref] : []
			);
		});
		const registry =
			refs.length > 0
				? await this.registryCredentials.issue(
						machineId,
						registryId,
						refs.map((ref) => repositoryAccess(ref, PULL_ACTIONS)),
						REGISTRY_TOKEN.PULL_TTL_SECONDS
					)
				: null;
		if (!registry) {
			throw new NotFoundException(
				apiError(
					MachineApiErrorCode.ASSIGNMENT_STALE,
					UNREFERENCED_REGISTRY_MESSAGE
				)
			);
		}
		return { registryId, registry: machineRegistry(registry) };
	}
}
