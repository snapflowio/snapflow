/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	QueryOrder,
	RequestContext,
	TransactionPropagation,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CoalescingRunner } from '../../../common/utils/concurrency/coalescing-runner.util';
import { fullJitterBackoffMilliseconds } from '../../../common/utils/concurrency/full-jitter-backoff.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { ACTIVE_BACKEND_STATES } from '../../constants/exposure.constants';
import { NETWORKING_RECONCILIATION } from '../../constants/networking.constants';
import { NetworkingEvents } from '../../constants/networking-events.constants';
import { Edge } from '../../entities/edge.entity';
import { Exposure } from '../../entities/exposure.entity';
import { ExposureBackend } from '../../entities/exposure-backend.entity';
import { EXPOSURE_BACKEND_STATE } from '../../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../../enums/exposure-desired-state.enum';
import { NETWORK_PROTOCOL } from '../../enums/network-protocol.enum';
import {
	deletingExposureIdsWithDns,
	dnsRetryDue,
	dnsRetryOrder,
} from '../../queries/exposure-dns.query';
import { requiresExposureCutover } from '../../utils/exposure/exposure-cutover.util';
import {
	findLiveBackends,
	lockExposureNetwork,
	lockExposures,
} from '../../utils/network-lock.util';
import { DeploymentAddressService } from './deployment-address.service';
import { ExposureActivationService } from './exposure-activation.service';
import { ExposureManagedDnsService } from './exposure-managed-dns.service';
import { ExposureReconciliationQueueService } from './exposure-reconciliation-queue.service';

@Injectable()
export class ExposureDnsReconcilerService {
	private readonly logger = new Logger(ExposureDnsReconcilerService.name);
	private readonly readyActivations = new CoalescingRunner(() =>
		RequestContext.create(this.entityManager, () => this.activateReady())
	);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly managedDns: ExposureManagedDnsService,
		private readonly activation: ExposureActivationService,
		private readonly exposureQueue: ExposureReconciliationQueueService,
		private readonly addresses: DeploymentAddressService
	) {}

	async reconcileReady(): Promise<void> {
		await this.readyActivations.run();
		await RequestContext.create(this.entityManager, () =>
			this.reconcileDeleting()
		);
		await RequestContext.create(this.entityManager, () =>
			this.addresses.reconcileDns()
		);
	}

	@OnEvent(NetworkingEvents.EXPOSURE_DNS_ACTIVATION_REQUESTED)
	handleActivationRequested(): void {
		this.readyActivations.run().catch((error: unknown) => {
			this.logger.warn(
				`Exposure DNS activation pass failed: ${errorMessage(error)}`
			);
		});
	}

	private async activateReady(): Promise<void> {
		const now = await databaseNow(this.entityManager);
		const ready = await this.entityManager.find(
			ExposureBackend,
			{
				protocol: NETWORK_PROTOCOL.HTTP,
				state: {
					$in: [EXPOSURE_BACKEND_STATE.PENDING, EXPOSURE_BACKEND_STATE.ACTIVE],
				},
				edgeAcknowledgedAt: { $ne: null },
				machineAcknowledgedAt: { $ne: null },
				dnsActivatedAt: null,
				leaseExpiresAt: { $gt: now },
				...dnsRetryDue(now),
			},
			{
				orderBy: [dnsRetryOrder(), { id: QueryOrder.ASC }],
				limit: NETWORKING_RECONCILIATION.claimBatchSize,
			}
		);
		for (const backend of ready) {
			try {
				await this.reconcileBackendById(backend.id);
			} catch (error) {
				this.logger.warn(
					`Exposure backend ${backend.id} DNS reconciliation failed: ${errorMessage(error)}`
				);
				await this.deferDns(ExposureBackend, backend, now);
			}
		}
	}

	private async reconcileDeleting(): Promise<void> {
		const now = await databaseNow(this.entityManager);
		const exposures = await this.entityManager.find(Exposure, {
			id: { $in: await deletingExposureIdsWithDns(this.entityManager, now) },
		});
		for (const exposure of exposures) {
			try {
				await this.removeManagedDns(exposure);
			} catch (error) {
				this.logger.warn(
					`Exposure ${exposure.id} DNS deletion failed: ${errorMessage(error)}`
				);
				await this.deferDns(Exposure, exposure, now);
			}
		}
	}

	private async deferDns(
		entity: typeof Exposure | typeof ExposureBackend,
		row: Pick<Exposure | ExposureBackend, 'id' | 'dnsAttempt'>,
		now: Date
	): Promise<void> {
		const delay = fullJitterBackoffMilliseconds(row.dnsAttempt, {
			baseMilliseconds: NETWORKING_RECONCILIATION.baseRetryDelayMilliseconds,
			capMilliseconds: NETWORKING_RECONCILIATION.maximumRetryDelayMilliseconds,
		});
		const where = { id: row.id, dnsAttempt: row.dnsAttempt };
		const retry = {
			dnsAttempt: row.dnsAttempt + 1,
			dnsRetryAt: addMilliseconds(now, delay),
		};
		const deferred =
			entity === Exposure
				? this.entityManager.nativeUpdate(Exposure, where, retry)
				: this.entityManager.nativeUpdate(ExposureBackend, where, retry);
		await deferred.catch((error: unknown) => {
			this.logger.warn(
				`DNS retry for ${row.id} could not be deferred; it retries on the next pass: ${errorMessage(error)}`
			);
		});
	}

	private async removeManagedDns(exposure: Exposure): Promise<void> {
		await this.managedDns.remove(exposure);
		await this.entityManager.transactional(
			async (manager) => {
				const [current] = await lockExposures(manager, [exposure.id]);
				if (
					!current ||
					current.generation !== exposure.generation ||
					current.desiredState !== EXPOSURE_DESIRED_STATE.DELETING ||
					current.managedDnsDeletedAt
				)
					return;
				const liveBackend = await manager.findOne(
					ExposureBackend,
					{
						exposureId: current.id,
						state: { $in: [...ACTIVE_BACKEND_STATES] },
					},
					{ fields: ['id'], disableIdentityMap: true }
				);
				if (liveBackend) return;
				current.managedDnsDeletedAt = await databaseNow(manager);
				current.dnsAttempt = 0;
				current.dnsRetryAt = null;
				await this.exposureQueue.enqueue(
					manager,
					current.id,
					current.generation
				);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async reconcileBackendById(backendId: string): Promise<void> {
		const candidate = await this.entityManager.findOne(
			ExposureBackend,
			{ id: backendId },
			{ fields: ['exposureId'], disableIdentityMap: true }
		);
		if (!candidate) return;

		const target = await this.entityManager.transactional(
			(manager) => this.resolveTarget(manager, candidate.exposureId, backendId),
			{ propagation: TransactionPropagation.REQUIRED }
		);
		if (!target) return;

		await this.managedDns.pointAt(target.exposure, target.edge);

		await this.entityManager.transactional(
			async (manager) => {
				const current = await this.resolveTarget(
					manager,
					candidate.exposureId,
					backendId
				);
				if (
					!current ||
					current.exposure.generation !== target.exposure.generation ||
					current.edge.id !== target.edge.id ||
					current.edge.publicHost !== target.edge.publicHost
				)
					return;
				const network = await lockExposureNetwork(manager, [
					current.exposure.id,
				]);
				const backend = network.backends.find(({ id }) => id === backendId);
				if (
					!backend ||
					!this.awaitsDns(current.exposure, backend, current.observedAt)
				)
					return;
				backend.dnsActivatedAt = current.observedAt;
				backend.dnsAttempt = 0;
				backend.dnsRetryAt = null;
				if (backend.state === EXPOSURE_BACKEND_STATE.PENDING) {
					await manager.flush();
					await this.activation.activateReadyBackend(manager, backend.id);
				}
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async resolveTarget(
		manager: EntityManager,
		exposureId: string,
		backendId: string
	) {
		const [exposure] = await lockExposures(manager, [exposureId]);
		if (!exposure) return null;
		const observedAt = await databaseNow(manager);
		const edge = await this.dnsTargetEdge(
			manager,
			exposure,
			backendId,
			observedAt
		);
		return edge ? { exposure, edge, observedAt } : null;
	}

	private async dnsTargetEdge(
		manager: EntityManager,
		exposure: Exposure,
		backendId: string,
		observedAt: Date
	): Promise<Edge | null> {
		const liveBackends = await findLiveBackends(manager, [exposure.id]);
		const planned = liveBackends.find(({ id }) => id === backendId);
		if (!planned || !this.awaitsDns(exposure, planned, observedAt)) return null;
		const edge = await manager.findOne(Edge, { id: planned.edgeId });
		if (!edge || planned.dnsTargetHost !== edge.publicHost) return null;
		const awaitsCutover =
			requiresExposureCutover(
				planned,
				liveBackends.filter(
					(backend) => backend.state !== EXPOSURE_BACKEND_STATE.DRAINING
				)
			) && !planned.cutoverStartedAt;
		return awaitsCutover ? null : edge;
	}

	private awaitsDns(
		exposure: Exposure,
		backend: ExposureBackend,
		observedAt: Date
	): boolean {
		return (
			(backend.state === EXPOSURE_BACKEND_STATE.PENDING ||
				backend.state === EXPOSURE_BACKEND_STATE.ACTIVE) &&
			backend.edgeAcknowledgedAt !== null &&
			backend.machineAcknowledgedAt !== null &&
			backend.dnsActivatedAt === null &&
			exposure.desiredState === EXPOSURE_DESIRED_STATE.ACTIVE &&
			backend.exposureGeneration === exposure.generation &&
			backend.leaseExpiresAt > observedAt
		);
	}
}
