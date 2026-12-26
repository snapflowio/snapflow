/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { EXPOSURE_CUTOVER } from '../../constants/exposure.constants';
import { ExposureBackend } from '../../entities/exposure-backend.entity';
import { EXPOSURE_BACKEND_STATE } from '../../enums/exposure-backend-state.enum';
import { NETWORK_PROTOCOL } from '../../enums/network-protocol.enum';
import { dnsReadyBackendIds } from '../../queries/managed-dns.query';
import type { ExposureCutoverPair } from '../../types/exposure-cutover.types';
import { exposureCutoverPredecessor } from '../../utils/exposure/exposure-cutover.util';
import { lockExposureNetwork } from '../../utils/network-lock.util';
import {
	EXPOSURE_NOT_FOUND,
	exposureCutoverRejected,
} from '../../utils/networking-error.util';
import { MachineBindingTargetService } from '../machine-tunnel/machine-binding-target.service';
import { ManagedHostnameService } from '../managed-hostname.service';
import { NetworkControlVersionService } from '../network-control-version.service';
import { ExposureActivationService } from './exposure-activation.service';

type RollbackTarget = Awaited<
	ReturnType<ExposureCutoverService['fenceRollback']>
>;

@Injectable()
export class ExposureCutoverService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly activation: ExposureActivationService,
		private readonly managedHostnames: ManagedHostnameService,
		private readonly versions: NetworkControlVersionService,
		private readonly bindingTargets: MachineBindingTargetService
	) {}

	async list(): Promise<ExposureCutoverPair[]> {
		const observedAt = await databaseNow(this.entityManager);
		const candidates = await this.entityManager.find(
			ExposureBackend,
			{
				protocol: NETWORK_PROTOCOL.HTTP,
				state: EXPOSURE_BACKEND_STATE.PENDING,
				edgeAcknowledgedAt: { $ne: null },
				machineAcknowledgedAt: { $ne: null },
				leaseExpiresAt: { $gt: observedAt },
			},
			{
				orderBy: { createdAt: 'ASC', id: 'ASC' },
				limit: EXPOSURE_CUTOVER.maximumListSize,
			}
		);
		if (candidates.length === 0) return [];

		const predecessors = await this.entityManager.find(
			ExposureBackend,
			{
				exposureId: {
					$in: candidates.map((backend) => backend.exposureId),
				},
				state: EXPOSURE_BACKEND_STATE.ACTIVE,
				edgeAcknowledgedAt: { $ne: null },
				machineAcknowledgedAt: { $ne: null },
				leaseExpiresAt: { $gt: observedAt },
			},
			{ orderBy: { createdAt: 'ASC', id: 'ASC' } }
		);

		const readyIds = await dnsReadyBackendIds(
			this.entityManager,
			candidates.map(({ id }) => id)
		);
		return candidates.flatMap((candidate) => {
			const predecessor = exposureCutoverPredecessor(candidate, predecessors);
			return predecessor
				? [{ candidate, predecessor, dnsActive: readyIds.has(candidate.id) }]
				: [];
		});
	}

	async begin(backendId: string): Promise<ExposureCutoverPair> {
		return this.entityManager.transactional(
			async (manager) => {
				const cutover = await this.lockCutover(manager, backendId);
				if (!cutover.candidate.cutoverStartedAt) {
					cutover.candidate.cutoverStartedAt = cutover.observedAt;
					cutover.candidate.cutoverVerifiedAt = null;
					await manager.flush();
				}
				return {
					candidate: cutover.candidate,
					predecessor: cutover.predecessor,
					dnsActive: await this.isDnsActive(manager, cutover.candidate),
				};
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async verify(backendId: string): Promise<ExposureCutoverPair> {
		return this.entityManager.transactional(
			async (manager) => {
				const cutover = await this.lockCutover(manager, backendId);
				if (!cutover.candidate.cutoverStartedAt) {
					throw new ConflictException(
						exposureCutoverRejected('Exposure cutover has not started')
					);
				}
				if (!(await this.isDnsActive(manager, cutover.candidate))) {
					throw new ConflictException(
						exposureCutoverRejected('Exposure cutover DNS is not active')
					);
				}
				cutover.candidate.cutoverVerifiedAt ??= cutover.observedAt;
				await manager.flush();
				await this.activation.activateReadyBackend(
					manager,
					cutover.candidate.id
				);
				const activated = await manager.findOneOrFail(ExposureBackend, {
					id: cutover.candidate.id,
				});
				return {
					candidate: activated,
					predecessor: cutover.predecessor,
					dnsActive: true,
				};
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async rollback(backendId: string): Promise<ExposureCutoverPair> {
		const target = await this.entityManager.transactional(
			(manager) => this.fenceRollback(manager, backendId),
			{ propagation: TransactionPropagation.REQUIRED }
		);
		if (target.dnsHostname) {
			await this.managedHostnames.point(target.dnsHostname);
		}
		return this.entityManager.transactional(
			(manager) => this.completeRollback(manager, backendId, target),
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async fenceRollback(manager: EntityManager, backendId: string) {
		const cutover = await this.lockCutover(manager, backendId);
		if (!cutover.candidate.cutoverStartedAt) {
			throw new ConflictException(
				exposureCutoverRejected('Exposure cutover has not started')
			);
		}
		if (cutover.candidate.cutoverVerifiedAt) {
			throw new ConflictException(
				exposureCutoverRejected(
					'A verified exposure cutover cannot be rolled back'
				)
			);
		}
		cutover.candidate.cutoverStartedAt = null;
		return {
			dnsHostname: cutover.exposure.dnsHostname,
			predecessorId: cutover.predecessor.id,
		};
	}

	private async completeRollback(
		manager: EntityManager,
		backendId: string,
		target: RollbackTarget
	): Promise<ExposureCutoverPair> {
		const cutover = await this.lockCutover(manager, backendId);
		if (
			cutover.candidate.cutoverStartedAt ||
			cutover.predecessor.id !== target.predecessorId
		) {
			throw new ConflictException(
				exposureCutoverRejected(
					'Exposure cutover changed during its rollback; the candidate awaits a new cutover'
				)
			);
		}
		cutover.candidate.state = EXPOSURE_BACKEND_STATE.RELEASED;
		cutover.candidate.releasedAt = cutover.observedAt;
		cutover.candidate.failureReason = EXPOSURE_CUTOVER.rollbackFailureReason;
		await manager.flush();
		await this.bindingTargets.reviseOrRelease(
			manager,
			[cutover.candidate.bindingId],
			cutover.observedAt
		);
		await this.versions.bumpEdges(
			manager,
			[cutover.candidate.edgeId, cutover.predecessor.edgeId],
			cutover.observedAt
		);
		await this.versions.bumpMachines(
			manager,
			[cutover.candidate.machineId],
			cutover.observedAt
		);
		return {
			candidate: cutover.candidate,
			predecessor: cutover.predecessor,
			dnsActive: false,
		};
	}

	private async isDnsActive(
		manager: EntityManager,
		{ id }: ExposureBackend
	): Promise<boolean> {
		const readyIds = await dnsReadyBackendIds(manager, [id]);
		return readyIds.has(id);
	}

	private async lockCutover(manager: EntityManager, backendId: string) {
		const snapshot = await manager.findOne(
			ExposureBackend,
			{ id: backendId },
			{ fields: ['exposureId'], disableIdentityMap: true }
		);
		if (!snapshot) throw new NotFoundException(EXPOSURE_NOT_FOUND);
		const network = await lockExposureNetwork(manager, [snapshot.exposureId]);
		const [exposure] = network.exposures;
		if (!exposure) throw new NotFoundException(EXPOSURE_NOT_FOUND);
		const observedAt = await databaseNow(manager);
		const backends = network.backends.filter(
			(backend) => backend.state !== EXPOSURE_BACKEND_STATE.DRAINING
		);
		const candidate = backends.find((backend) => backend.id === backendId);
		if (!candidate || candidate.state !== EXPOSURE_BACKEND_STATE.PENDING) {
			throw new ConflictException(
				exposureCutoverRejected(
					'Exposure cutover candidate is no longer pending'
				)
			);
		}
		if (
			candidate.protocol !== NETWORK_PROTOCOL.HTTP ||
			candidate.exposureGeneration !== exposure.generation
		) {
			throw new ConflictException(
				exposureCutoverRejected('Exposure cutover candidate has been fenced')
			);
		}
		const predecessor = exposureCutoverPredecessor(candidate, backends);
		if (!predecessor) {
			throw new ConflictException(
				exposureCutoverRejected('Exposure cutover has no active predecessor')
			);
		}
		this.assertAcknowledgedAndLive(candidate, observedAt, 'candidate');
		this.assertAcknowledgedAndLive(predecessor, observedAt, 'predecessor');
		return {
			candidate,
			exposure,
			observedAt,
			predecessor,
		};
	}

	private assertAcknowledgedAndLive(
		backend: ExposureBackend,
		observedAt: Date,
		role: 'candidate' | 'predecessor'
	): void {
		if (
			!backend.edgeAcknowledgedAt ||
			!backend.machineAcknowledgedAt ||
			backend.leaseExpiresAt <= observedAt
		) {
			throw new ConflictException(
				exposureCutoverRejected(
					`Exposure cutover ${role} is not fully acknowledged and live`
				)
			);
		}
	}
}
