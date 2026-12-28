/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { sql } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import {
	Injectable,
	NotFoundException,
	UnprocessableEntityException,
} from '@nestjs/common';
import { tenantScopedRelationKey } from '../../infra/database/utils/composite-relation-key.util';
import type { Workload } from '../../workload/entities/workload.entity';
import type { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import { WorkloadSecretBinding } from '../../workload/entities/workload-secret-binding.entity';
import {
	SECRET_DELIVERY_OUTCOME,
	type SecretDeliveryOutcome,
} from '../constants/secret.constants';
import { SecretDeliveryEvent } from '../entities/secret-delivery-event.entity';
import { SecretVersion } from '../entities/secret-version.entity';
import {
	usesManagedSecrets,
	workloadIdsWithSecrets,
	workloadSecretEnvelope,
} from '../queries/secret-binding.query';
import { SecretVersionCipherService } from './secret-version-cipher.service';
import { WorkloadSecretEnvCipher } from './workload-secret-env-cipher.service';

interface WorkloadSecretDelivery {
	workload: Pick<Workload, 'id' | 'organizationId'>;
	placement: Pick<
		WorkloadPlacement,
		'id' | 'machineId' | 'assignmentGeneration'
	>;
	machineSessionId: string;
	specGeneration: number;
}

type WorkloadSecretDeliveryResult =
	| { delivered: true; environment: Record<string, string>; managed: boolean }
	| { delivered: false };

@Injectable()
export class MachineWorkloadSecretDeliveryService {
	constructor(
		private readonly cipher: SecretVersionCipherService,
		private readonly envCipher: WorkloadSecretEnvCipher
	) {}

	workloadsWithSecrets(
		manager: EntityManager,
		workloadIds: readonly string[]
	): Promise<ReadonlySet<string>> {
		return workloadIdsWithSecrets(manager, workloadIds);
	}

	async deliverEnvironment(
		manager: EntityManager,
		delivery: WorkloadSecretDelivery
	): Promise<WorkloadSecretDeliveryResult> {
		const { workload } = delivery;
		const bindings = await manager.find(
			WorkloadSecretBinding,
			{
				workloadId: tenantScopedRelationKey(
					workload.id,
					workload.organizationId
				),
			},
			{ orderBy: { environmentName: 'ASC' } }
		);
		const environment = this.envCipher.open(
			workload,
			await workloadSecretEnvelope(manager, workload.id)
		);
		if (bindings.length === 0) {
			return {
				delivered: true,
				environment,
				managed: await usesManagedSecrets(manager, workload.id),
			};
		}

		const versions = await manager.find(
			SecretVersion,
			{
				id: {
					$in: [
						...new Set(bindings.map(({ secretVersionId }) => secretVersionId)),
					],
				},
			},
			{ populate: ['encryptedEnvelope'], refresh: true }
		);
		const versionById = new Map(
			versions.map((version) => [version.id, version])
		);
		for (const binding of bindings) {
			let plaintext: Buffer;
			try {
				plaintext = this.cipher.decryptLoadedVersion(
					workload.organizationId,
					versionById.get(binding.secretVersionId)
				);
			} catch (error) {
				const rejectedOutcome = rejectedDeliveryOutcome(error);
				if (!rejectedOutcome) throw error;
				clearEnvironment(environment);
				await this.record(manager, delivery, [binding], rejectedOutcome);
				return { delivered: false };
			}
			try {
				environment[binding.environmentName] = plaintext.toString('utf8');
			} finally {
				plaintext.fill(0);
			}
		}
		await this.record(
			manager,
			delivery,
			bindings,
			SECRET_DELIVERY_OUTCOME.DELIVERED
		);
		return { delivered: true, environment, managed: true };
	}

	private async record(
		manager: EntityManager,
		delivery: WorkloadSecretDelivery,
		bindings: readonly WorkloadSecretBinding[],
		outcome: SecretDeliveryOutcome
	): Promise<void> {
		await manager
			.createQueryBuilder(SecretDeliveryEvent)
			.insert(
				bindings.map((binding) => ({
					id: randomUUID(),
					organizationId: delivery.workload.organizationId,
					secretVersionId: binding.secretVersionId,
					workloadId: delivery.workload.id,
					placementId: delivery.placement.id,
					machineSessionId: delivery.machineSessionId,
					specGeneration: delivery.specGeneration,
					machineId: delivery.placement.machineId,
					assignmentGeneration: delivery.placement.assignmentGeneration,
					environmentName: binding.environmentName,
					outcome,
					createdAt: sql.now(),
				}))
			)
			.onConflict([
				'placementId',
				'specGeneration',
				'machineSessionId',
				'secretVersionId',
				'environmentName',
			])
			.ignore()
			.execute();
	}
}

export function clearEnvironment(environment: Record<string, string>): void {
	for (const name of Object.keys(environment)) {
		delete environment[name];
	}
}

function rejectedDeliveryOutcome(error: unknown): SecretDeliveryOutcome | null {
	if (error instanceof NotFoundException) {
		return SECRET_DELIVERY_OUTCOME.REJECTED_MISSING;
	}
	if (error instanceof UnprocessableEntityException) {
		return SECRET_DELIVERY_OUTCOME.REJECTED_REVOKED;
	}
	return null;
}
