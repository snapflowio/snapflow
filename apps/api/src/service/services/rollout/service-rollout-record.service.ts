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
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import type * as z from 'zod';
import { WorkInterruptedError } from '../../../common/exceptions/work-interrupted.exception';
import { DEPLOYMENT_KILLED_REASON } from '../../../deployment/constants/deployment.constants';
import { Deployment } from '../../../deployment/entities/deployment.entity';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { SERVICE_ROLLOUT_TAKEN_OVER_REASON } from '../../constants/service.constants';
import { ServiceEvents } from '../../constants/service-events.constants';
import type { Service } from '../../entities/service.entity';
import { ServiceRollout } from '../../entities/service-rollout.entity';
import { ServiceRolloutStage } from '../../enums/service-rollout-stage.enum';
import type { ServiceRolloutStrategy } from '../../enums/service-rollout-strategy.enum';
import { ServiceReplicasChangedEvent } from '../../events/service-replicas-changed.event';
import {
	type RestorableVersion,
	restorableVersionSchema,
} from '../../schemas/restorable-version.schema';
import {
	type ServiceRelease,
	serviceReleaseSchema,
} from '../../schemas/service-release.schema';
import { ServiceEnvironmentNetworkService } from '../configuration/service-environment-network.service';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../configuration/service-secret-cipher.service';

export interface RolloutStart {
	deploymentId: string | null;
	strategy: ServiceRolloutStrategy;
	release: ServiceRelease;
	previous: RestorableVersion | null;
	previousWorkloadIds: readonly string[];
}

type RolloutProgression = Partial<
	Pick<
		ServiceRollout,
		| 'stage'
		| 'strategy'
		| 'failure'
		| 'encryptedPrevious'
		| 'dataBackupArtifactId'
	>
>;

async function assertDeploying(
	manager: EntityManager,
	deploymentId: string
): Promise<void> {
	const deployment = await manager.findOne(
		Deployment,
		{ id: deploymentId, status: DeploymentStatus.RUNNING },
		{ lockMode: LockMode.PESSIMISTIC_READ }
	);
	if (!deployment) throw new Error(DEPLOYMENT_KILLED_REASON);
}

@Injectable()
export class ServiceRolloutRecordService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: ServiceSecretCipher,
		private readonly committedEvents: CommittedEventPublisher,
		private readonly network: ServiceEnvironmentNetworkService
	) {}

	find(serviceId: string): Promise<ServiceRollout | null> {
		return this.entityManager.fork().findOne(ServiceRollout, { serviceId });
	}

	async start(
		service: Service,
		{
			deploymentId,
			strategy,
			release,
			previous,
			previousWorkloadIds,
		}: RolloutStart
	): Promise<ServiceRollout> {
		return this.entityManager.fork().transactional(async (manager) => {
			if (deploymentId) await assertDeploying(manager, deploymentId);
			await manager.nativeDelete(ServiceRollout, { serviceId: service.id });
			const rollout = manager.create(ServiceRollout, {
				id: randomUUID(),
				serviceId: service.id,
				deploymentId,
				holder: randomUUID(),
				stage: ServiceRolloutStage.STARTING,
				strategy,
				previousWorkloadIds: [...previousWorkloadIds],
				encryptedRelease: this.cipher.seal(
					service,
					ServiceSecretField.ROLLOUT_RELEASE,
					JSON.stringify(release)
				),
				encryptedPrevious:
					previous &&
					this.cipher.seal(
						service,
						ServiceSecretField.ROLLOUT_PREVIOUS,
						JSON.stringify(previous)
					),
			});
			await manager.flush();
			return rollout;
		});
	}

	async takeOver(rollout: ServiceRollout): Promise<void> {
		const holder = randomUUID();
		const recoveries = rollout.recoveries + 1;
		await this.update(rollout, { holder, recoveries });
	}

	async advance(
		rollout: ServiceRollout,
		progression: RolloutProgression
	): Promise<void> {
		await this.update(rollout, progression);
		if (!progression.stage && !progression.strategy) return;
		this.committedEvents.publish(
			ServiceEvents.REPLICAS_CHANGED,
			new ServiceReplicasChangedEvent(rollout.serviceId)
		);
	}

	confirmHeld(rollout: ServiceRollout): Promise<void> {
		return this.entityManager
			.fork()
			.transactional((manager) => this.assertHeld(manager, rollout));
	}

	async assertHeld(
		manager: EntityManager,
		{ id, holder }: ServiceRollout
	): Promise<void> {
		const held = await manager.findOne(
			ServiceRollout,
			{ id, holder },
			{ lockMode: LockMode.PESSIMISTIC_READ, refresh: true }
		);
		if (!held) {
			throw new WorkInterruptedError(SERVICE_ROLLOUT_TAKEN_OVER_REASON);
		}
	}

	release(service: Service, rollout: ServiceRollout): ServiceRelease | null {
		return this.open(
			service,
			ServiceSecretField.ROLLOUT_RELEASE,
			rollout.encryptedRelease,
			serviceReleaseSchema
		);
	}

	previous(
		service: Service,
		rollout: ServiceRollout
	): RestorableVersion | null {
		return this.open(
			service,
			ServiceSecretField.ROLLOUT_PREVIOUS,
			rollout.encryptedPrevious,
			restorableVersionSchema
		);
	}

	private open<Schema extends z.ZodType>(
		service: Service,
		field: ServiceSecretField,
		envelope: string | null,
		schema: Schema
	): z.output<Schema> | null {
		if (!envelope) return null;
		const opened = schema.safeParse(
			JSON.parse(this.cipher.open(service, field, envelope))
		);
		return opened.success ? opened.data : null;
	}

	private async update(
		rollout: ServiceRollout,
		changes: RolloutProgression &
			Partial<Pick<ServiceRollout, 'holder' | 'recoveries'>>
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const updated = await manager.nativeUpdate(
				ServiceRollout,
				{ id: rollout.id, holder: rollout.holder },
				{ ...changes, updatedAt: new Date() }
			);
			if (updated === 0) {
				throw new WorkInterruptedError(SERVICE_ROLLOUT_TAKEN_OVER_REASON);
			}
			if (changes.stage || changes.strategy) {
				await this.network.reconcile(manager, rollout.serviceId);
			}
		});
		Object.assign(rollout, changes);
	}
}
