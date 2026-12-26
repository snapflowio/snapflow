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
import { OnEvent } from '@nestjs/event-emitter';
import { CloudflareDomainProvider } from '../../cloudflare/services/cloudflare-domain-provider.service';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { CoalescingRunner } from '../../common/utils/concurrency/coalescing-runner.util';
import { forEachConcurrently } from '../../common/utils/concurrency/for-each-concurrently.util';
import {
	type FullJitterBackoff,
	fullJitterBackoffMilliseconds,
} from '../../common/utils/concurrency/full-jitter-backoff.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { addMilliseconds } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { lockRowIdsForNoKeyUpdate } from '../../infra/database/utils/row-lock.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import {
	MANAGED_DNS_MOVE,
	MANAGED_HOSTNAME_LOCK,
	MANAGED_HOSTNAME_RELEASE,
} from '../constants/managed-hostname.constants';
import { NetworkingEvents } from '../constants/networking-events.constants';
import { ManagedHostname } from '../entities/managed-hostname.entity';
import { ManagedHostnameKind } from '../enums/managed-hostname-kind.enum';
import { maintainedHostEdgeIds } from '../queries/host-edge.query';
import {
	activatableBackendIds,
	type DnsMove,
	dnsMove,
	dueDnsMoves,
} from '../queries/managed-dns.query';
import {
	isManagedHostnameUnused,
	recordCustomHostname,
	type UnusedManagedHostname,
	unusedManagedHostnames,
} from '../queries/managed-hostname.query';
import type { ManagedCustomHostname } from '../types/networking.types';
import { ExposureActivationService } from './exposure/exposure-activation.service';
import { NetworkControlVersionService } from './network-control-version.service';

type Attempt = Pick<ManagedHostname, 'id' | 'attempt'>;

@Injectable()
export class ManagedHostnameService {
	private readonly logger = new Logger(ManagedHostnameService.name);
	private readonly hosted: boolean;
	private readonly passes = new CoalescingRunner(() => this.pass());

	constructor(
		private readonly entityManager: EntityManager,
		private readonly provider: CloudflareDomainProvider,
		private readonly locks: RedisLockProvider,
		private readonly activation: ExposureActivationService,
		private readonly versions: NetworkControlVersionService,
		config: TypedConfigService
	) {
		this.hosted = config.get('deployment').hosted;
	}

	isAvailable(): boolean {
		return this.provider.isConfigured();
	}

	ensureCustomHostname(
		organizationId: string,
		hostname: string,
		originHostname: string
	): Promise<ManagedCustomHostname> {
		return this.exclusive(hostname, async () => {
			await recordCustomHostname(this.entityManager.fork(), {
				hostname,
				organizationId,
			});
			return this.provider.ensure(hostname, originHostname, organizationId);
		});
	}

	reconcile(): Promise<void> {
		return this.passes.run();
	}

	@OnEvent(NetworkingEvents.MANAGED_DNS_REQUESTED)
	handleRequested(): void {
		this.passes.run().catch((error: unknown) => {
			this.logger.warn(`Managed DNS pass failed: ${errorMessage(error)}`);
		});
	}

	point(hostname: string): Promise<void> {
		return this.exclusive(hostname, async () => {
			const manager = this.entityManager.fork();
			const move = await dnsMove(manager, hostname);
			if (!move) return;
			await this.markAttempt(manager, move, MANAGED_DNS_MOVE.backoff);
			if (this.managesRecords()) {
				await this.provider.ensureManagedCname(hostname, move.targetHost, true);
			}
			await this.confirm(manager, move);
		});
	}

	async releaseUnused(): Promise<void> {
		const manager = this.entityManager.fork();
		const unused = await unusedManagedHostnames(
			manager,
			await databaseNow(manager),
			MANAGED_HOSTNAME_RELEASE.batchSize
		);
		await forEachConcurrently(
			unused,
			MANAGED_HOSTNAME_RELEASE.concurrency,
			(managed) => this.release(managed)
		);
	}

	private async pass(): Promise<void> {
		const manager = this.entityManager.fork();
		await forEachConcurrently(
			await dueDnsMoves(manager, MANAGED_DNS_MOVE.batchSize),
			MANAGED_DNS_MOVE.concurrency,
			({ hostname }) => this.tryPoint(hostname)
		);
		const backendIds = await activatableBackendIds(
			manager,
			MANAGED_DNS_MOVE.batchSize
		);
		for (const backendId of backendIds) await this.tryActivate(backendId);
	}

	private async tryPoint(hostname: string): Promise<void> {
		scopedAbortSignal()?.throwIfAborted();
		try {
			await this.point(hostname);
		} catch (error) {
			scopedAbortSignal()?.throwIfAborted();
			this.logger.warn(
				`Pointing hostname ${hostname} at its edge failed: ${errorMessage(error)}`
			);
		}
	}

	private async tryActivate(backendId: string): Promise<void> {
		scopedAbortSignal()?.throwIfAborted();
		try {
			await this.activation.activateReadyBackend(
				this.entityManager.fork(),
				backendId
			);
		} catch (error) {
			this.logger.warn(
				`Activating exposure backend ${backendId} failed: ${errorMessage(error)}`
			);
		}
	}

	private async confirm(
		manager: EntityManager,
		{ id, targetHost }: DnsMove
	): Promise<void> {
		await manager.nativeUpdate(
			ManagedHostname,
			{ id },
			{ targetHost, attempt: 0, retryAt: null }
		);
		const edgeIds = await maintainedHostEdgeIds(manager, id);
		if (edgeIds.length === 0) return;
		await manager.transactional(async (transaction) =>
			this.versions.bumpEdges(
				transaction,
				edgeIds,
				await databaseNow(transaction)
			)
		);
	}

	private async release(managed: UnusedManagedHostname): Promise<void> {
		scopedAbortSignal()?.throwIfAborted();
		try {
			await this.exclusive(managed.hostname, async () => {
				const manager = this.entityManager.fork();
				const withdrawn = await this.whileUnused(manager, managed, (locked) =>
					this.markAttempt(locked, managed, MANAGED_HOSTNAME_RELEASE.backoff, {
						targetHost: null,
					})
				);
				if (!withdrawn) return;
				await this.unregister(managed);
				const deleted = await this.whileUnused(manager, managed, (locked) =>
					locked.nativeDelete(ManagedHostname, { id: managed.id })
				);
				if (deleted) return;
				await manager.nativeUpdate(
					ManagedHostname,
					{ id: managed.id },
					{ attempt: 0, retryAt: null }
				);
			});
		} catch (error) {
			scopedAbortSignal()?.throwIfAborted();
			this.logger.warn(
				`Releasing hostname ${managed.hostname} failed: ${errorMessage(error)}`
			);
		}
	}

	private whileUnused(
		manager: EntityManager,
		{ id }: UnusedManagedHostname,
		change: (transaction: EntityManager) => Promise<unknown>
	): Promise<boolean> {
		return manager.transactional(async (transaction) => {
			await lockRowIdsForNoKeyUpdate(transaction, ManagedHostname, [id]);
			if (!(await isManagedHostnameUnused(transaction, id))) return false;
			await change(transaction);
			return true;
		});
	}

	private unregister({
		kind,
		hostname,
		organizationId,
	}: UnusedManagedHostname): Promise<void> {
		switch (kind) {
			case ManagedHostnameKind.DNS_RECORD:
				return this.managesRecords()
					? this.provider.removeManagedCname(hostname)
					: Promise.resolve();
			case ManagedHostnameKind.CUSTOM_HOSTNAME:
				return this.provider.remove(hostname, organizationId);
		}
	}

	private managesRecords(): boolean {
		if (this.provider.isConfigured()) return true;
		if (this.hosted) {
			throw new Error('Cloudflare ingress is required for hosted exposure DNS');
		}
		return false;
	}

	private async markAttempt(
		manager: EntityManager,
		{ id, attempt }: Attempt,
		backoff: FullJitterBackoff,
		change: Partial<Pick<ManagedHostname, 'targetHost'>> = {}
	): Promise<void> {
		await manager.nativeUpdate(
			ManagedHostname,
			{ id },
			{
				...change,
				attempt: attempt + 1,
				retryAt: addMilliseconds(
					await databaseNow(manager),
					fullJitterBackoffMilliseconds(attempt, backoff)
				),
			}
		);
	}

	private async exclusive<Result>(
		hostname: string,
		task: () => Promise<Result>
	): Promise<Result> {
		const lease = await this.locks.acquire(
			`${MANAGED_HOSTNAME_LOCK.keyPrefix}${hostname}`,
			MANAGED_HOSTNAME_LOCK.ttlSeconds,
			MANAGED_HOSTNAME_LOCK.waitMilliseconds
		);
		return this.locks.holding(lease, task);
	}
}
