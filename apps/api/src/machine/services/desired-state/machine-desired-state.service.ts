/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { runSerializableTransaction } from '../../../infra/database/utils/serializable-transaction.util';
import { observeOperation } from '../../../infra/logging/utils/operation-observability.util';
import { MachineWorkloadSecretDeliveryService } from '../../../secrets/services/machine-workload-secret-delivery.service';
import { machineVolumeIds } from '../../../volume/queries/machine-volume.query';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import type {
	DesiredWorkload,
	MachineWorkloadDesiredState,
} from '../../dto/contract/workload-desired-state.dto';
import type { MachineSession } from '../../entities/machine-session.entity';
import { environmentWorkloads } from '../../queries/machine-environment.query';
import {
	desiredWorkloadOutcome,
	machineDesiredStateDocument,
	type WithheldDesiredWorkload,
} from '../../utils/desired-state/machine-desired-state.util';
import { countWithheldWorkload } from '../../utils/desired-state/withheld-workload-metrics.util';
import { workloadEnvironments } from '../../utils/desired-state/workload-environment.util';
import { MachineSessionService } from '../connection/machine-session.service';
import { DesiredSnapshotSetService } from './desired-snapshot-set.service';

interface BuiltDesiredState {
	document: MachineWorkloadDesiredState;
	withheld: readonly WithheldDesiredWorkload[];
}

@Injectable()
export class MachineDesiredStateService {
	private readonly logger = new Logger(MachineDesiredStateService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineSessions: MachineSessionService,
		private readonly desiredImages: DesiredSnapshotSetService,
		private readonly secretDelivery: MachineWorkloadSecretDeliveryService
	) {}

	build(
		machineId: string,
		session: MachineSession
	): Promise<MachineWorkloadDesiredState> {
		return observeOperation(
			'machine.desired_state.build',
			{},
			async () => {
				const { document, withheld } = await this.buildDocument(
					machineId,
					session
				);
				this.reportWithheld(machineId, withheld);
				return document;
			},
			{ 'machine.id': machineId }
		);
	}

	private buildDocument(
		machineId: string,
		session: MachineSession
	): Promise<BuiltDesiredState> {
		return runSerializableTransaction(this.entityManager, async (manager) => {
			const observedAt = await databaseNow(manager);
			const machine = await this.machineSessions.assertCurrent(
				manager,
				machineId,
				session.id,
				observedAt
			);
			const workloads = await manager.find(
				Workload,
				{ machineId, runtimeLifecycle: { $ne: null } },
				{
					fields: [
						'id',
						'ownerKind',
						'ownerId',
						'specGeneration',
						'runtimeLifecycle',
						'runtimeSpec',
						'runtimeSpecDigest',
						'runtimeDirectives',
						'runtimeRegistries',
						'sourceImage',
					],
					orderBy: { id: 'ASC' },
				}
			);
			const placements =
				workloads.length === 0
					? []
					: await manager.find(WorkloadPlacement, {
							machineId,
							releasedAt: null,
							workloadId: { $in: workloads.map(({ id }) => id) },
						});
			const workloadIdsWithSecrets =
				await this.secretDelivery.workloadsWithSecrets(
					manager,
					workloads.map(({ id }) => id)
				);
			const placementByWorkloadId = new Map(
				placements.map((placement) => [placement.workloadId, placement])
			);
			const desired: DesiredWorkload[] = [];
			const withheld: WithheldDesiredWorkload[] = [];
			for (const workload of workloads) {
				const outcome = desiredWorkloadOutcome(
					workload,
					placementByWorkloadId.get(workload.id),
					workloadIdsWithSecrets.has(workload.id)
				);
				if ('desired' in outcome) desired.push(outcome.desired);
				else withheld.push(outcome.withheld);
			}
			const deliveredIds = new Set(desired.map(({ workloadId }) => workloadId));
			const document = machineDesiredStateDocument({
				revision: machine.desiredStateRevision,
				generatedAt: machine.desiredStateGeneratedAt,
				expiresAt: session.expiresAt,
				workloads: desired,
				withheldWorkloads: withheld,
				environments: workloadEnvironments(
					desired.length === 0
						? []
						: await environmentWorkloads(manager, [...deliveredIds])
				),
				images: await this.desiredImages.forMachine(
					manager,
					machine,
					workloads.filter(({ id }) => deliveredIds.has(id))
				),
				volumeIds: await machineVolumeIds(manager, machineId),
			});
			return { document, withheld };
		});
	}

	private reportWithheld(
		machineId: string,
		withheld: readonly WithheldDesiredWorkload[]
	): void {
		for (const { workloadId, reason, detail } of withheld) {
			countWithheldWorkload(reason);
			this.logger.warn(
				`Withheld workload ${workloadId} from the desired state of machine ${machineId} (${reason}): ${detail}`
			);
		}
	}
}
