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
import { Sandbox } from '../../../sandbox/entities/sandbox.entity';
import { SandboxPlacement } from '../../../sandbox/entities/sandbox-placement.entity';
import { MachineSandboxSecretDeliveryService } from '../../../secrets/services/machine-sandbox-secret-delivery.service';
import type {
	DesiredSandbox,
	MachineSandboxDesiredState,
} from '../../dto/contract/sandbox-desired-state.dto';
import type { MachineSession } from '../../entities/machine-session.entity';
import {
	desiredSandboxOutcome,
	machineDesiredStateDocument,
	type WithheldDesiredSandbox,
} from '../../utils/desired-state/machine-desired-state.util';
import { countWithheldSandbox } from '../../utils/desired-state/withheld-sandbox-metrics.util';
import { MachineSessionService } from '../connection/machine-session.service';
import { DesiredSnapshotSetService } from './desired-snapshot-set.service';

interface BuiltDesiredState {
	document: MachineSandboxDesiredState;
	withheld: readonly WithheldDesiredSandbox[];
}

@Injectable()
export class MachineDesiredStateService {
	private readonly logger = new Logger(MachineDesiredStateService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineSessions: MachineSessionService,
		private readonly desiredSnapshots: DesiredSnapshotSetService,
		private readonly secretDelivery: MachineSandboxSecretDeliveryService
	) {}

	build(
		machineId: string,
		session: MachineSession
	): Promise<MachineSandboxDesiredState> {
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
			const sandboxes = await manager.find(
				Sandbox,
				{ machineId, runtimeLifecycle: { $ne: null } },
				{
					fields: [
						'id',
						'specGeneration',
						'runtimeLifecycle',
						'runtimeSpec',
						'runtimeSpecDigest',
						'runtimeDirectives',
						'runtimeRegistryId',
						'sourceImage',
					],
					orderBy: { id: 'ASC' },
				}
			);
			const placements =
				sandboxes.length === 0
					? []
					: await manager.find(SandboxPlacement, {
							machineId,
							releasedAt: null,
							sandboxId: { $in: sandboxes.map(({ id }) => id) },
						});
			const sandboxIdsWithSecrets =
				await this.secretDelivery.sandboxesWithSecrets(
					manager,
					sandboxes.map(({ id }) => id)
				);
			const placementBySandboxId = new Map(
				placements.map((placement) => [placement.sandboxId, placement])
			);
			const desired: DesiredSandbox[] = [];
			const withheld: WithheldDesiredSandbox[] = [];
			for (const sandbox of sandboxes) {
				const outcome = desiredSandboxOutcome(
					sandbox,
					placementBySandboxId.get(sandbox.id),
					sandboxIdsWithSecrets.has(sandbox.id)
				);
				if ('desired' in outcome) desired.push(outcome.desired);
				else withheld.push(outcome.withheld);
			}
			const deliveredIds = new Set(desired.map(({ sandboxId }) => sandboxId));
			const document = machineDesiredStateDocument({
				revision: machine.desiredStateRevision,
				generatedAt: machine.desiredStateGeneratedAt,
				expiresAt: session.expiresAt,
				sandboxes: desired,
				withheldSandboxes: withheld,
				snapshots: await this.desiredSnapshots.forMachine(
					manager,
					machine,
					sandboxes.filter(({ id }) => deliveredIds.has(id))
				),
			});
			return { document, withheld };
		});
	}

	private reportWithheld(
		machineId: string,
		withheld: readonly WithheldDesiredSandbox[]
	): void {
		for (const { sandboxId, reason, detail } of withheld) {
			countWithheldSandbox(reason);
			this.logger.warn(
				`Withheld sandbox ${sandboxId} from the desired state of machine ${machineId} (${reason}): ${detail}`
			);
		}
	}
}
