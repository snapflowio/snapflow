/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { addMilliseconds } from '../../../common/utils/time.util';
import { TransactionCommitHooks } from '../../../infra/database/subscribers/transaction-commit-hooks.subscriber';
import { NETWORKING_RECONCILIATION } from '../../constants/networking.constants';
import { NetworkingEvents } from '../../constants/networking-events.constants';
import type { Edge } from '../../entities/edge.entity';
import { Exposure } from '../../entities/exposure.entity';
import type { ExposureBackend } from '../../entities/exposure-backend.entity';
import { PublicPortReservation } from '../../entities/public-port-reservation.entity';
import { EXPOSURE_BACKEND_STATE } from '../../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../../enums/exposure-desired-state.enum';
import { EXPOSURE_OBSERVED_STATE } from '../../enums/exposure-observed-state.enum';
import { dnsMove } from '../../queries/managed-dns.query';
import { lockExposureNetwork } from '../../utils/network-lock.util';
import { MachineBindingTargetService } from '../machine-tunnel/machine-binding-target.service';
import { NetworkControlVersionService } from '../network-control-version.service';

@Injectable()
export class ExposureDeactivationService {
	constructor(
		private readonly versions: NetworkControlVersionService,
		private readonly bindingTargets: MachineBindingTargetService,
		private readonly events: EventEmitter2,
		private readonly commitHooks: TransactionCommitHooks
	) {}

	async deactivate(
		manager: EntityManager,
		exposure: Exposure,
		observedAt: Date
	): Promise<Date | null> {
		const { backends, edges } = await lockExposureNetwork(manager, [
			exposure.id,
		]);
		if (backends.length === 0) {
			return this.settleWithoutBackends(manager, exposure);
		}
		if (
			await this.awaitsDnsMove(manager, exposure, backends, edges, observedAt)
		) {
			this.commitHooks.runAfterCommit(manager, () => {
				this.events.emit(NetworkingEvents.MANAGED_DNS_REQUESTED);
			});
			return this.retryAfterBaseDelay(observedAt);
		}

		const drainDeadline = (await this.hasPortSuccessor(manager, exposure))
			? observedAt
			: addMilliseconds(
					observedAt,
					NETWORKING_RECONCILIATION.drainDurationMilliseconds
				);
		let nextCheckAt: number | undefined;
		for (const backend of backends) {
			if (backend.state !== EXPOSURE_BACKEND_STATE.DRAINING) {
				backend.state = EXPOSURE_BACKEND_STATE.DRAINING;
				backend.drainingAt = observedAt;
				backend.drainDeadline = drainDeadline;
			}
			if (backend.drainDeadline && backend.drainDeadline > observedAt) {
				const deadline = backend.drainDeadline.getTime();
				nextCheckAt =
					nextCheckAt === undefined
						? deadline
						: Math.min(nextCheckAt, deadline);
				continue;
			}
			backend.state = EXPOSURE_BACKEND_STATE.RELEASED;
			backend.releasedAt = observedAt;
		}
		await manager.flush();
		await this.bindingTargets.reviseOrRelease(
			manager,
			backends.map((backend) => backend.bindingId),
			observedAt
		);
		await this.versions.bumpEdges(
			manager,
			backends.map((backend) => backend.edgeId),
			observedAt
		);
		await this.versions.bumpMachines(
			manager,
			backends.map((backend) => backend.machineId),
			observedAt
		);
		if (nextCheckAt !== undefined) return new Date(nextCheckAt);
		if (exposure.desiredState === EXPOSURE_DESIRED_STATE.DELETING) {
			return this.retryAfterBaseDelay(observedAt);
		}
		return null;
	}

	private async awaitsDnsMove(
		manager: EntityManager,
		{ dnsHostname }: Exposure,
		backends: readonly ExposureBackend[],
		edges: readonly Edge[],
		observedAt: Date
	): Promise<boolean> {
		const servingEdgeIds = new Set(
			backends
				.filter(
					({ state, leaseExpiresAt }) =>
						state !== EXPOSURE_BACKEND_STATE.DRAINING &&
						leaseExpiresAt > observedAt
				)
				.map(({ edgeId }) => edgeId)
		);
		if (!dnsHostname || servingEdgeIds.size === 0) return false;
		const move = await dnsMove(manager, dnsHostname);
		return edges.some(
			({ id, publicHost }) =>
				servingEdgeIds.has(id) &&
				move?.currentHost === publicHost &&
				move.targetHost !== publicHost
		);
	}

	private async hasPortSuccessor(
		manager: EntityManager,
		exposure: Exposure
	): Promise<boolean> {
		if (!exposure.publicPortReservationId) return false;
		const successors = await manager.count(Exposure, {
			id: { $ne: exposure.id },
			publicPortReservationId: exposure.publicPortReservationId,
			desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
		});
		return successors > 0;
	}

	private async settleWithoutBackends(
		manager: EntityManager,
		exposure: Exposure
	): Promise<Date | null> {
		if (exposure.desiredState === EXPOSURE_DESIRED_STATE.DELETED) {
			exposure.observedState = EXPOSURE_OBSERVED_STATE.DELETED;
			exposure.lastError = null;
			return null;
		}
		if (exposure.desiredState !== EXPOSURE_DESIRED_STATE.DELETING) {
			exposure.observedState = EXPOSURE_OBSERVED_STATE.PENDING;
			return null;
		}
		await manager.nativeDelete(PublicPortReservation, {
			exposureId: exposure.id,
		});
		exposure.desiredState = EXPOSURE_DESIRED_STATE.DELETED;
		exposure.observedState = EXPOSURE_OBSERVED_STATE.DELETED;
		exposure.lastError = null;
		return null;
	}

	private retryAfterBaseDelay(observedAt: Date): Date {
		return addMilliseconds(
			observedAt,
			NETWORKING_RECONCILIATION.baseRetryDelayMilliseconds
		);
	}
}
