/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LockMode,
	RequestContext,
	TransactionPropagation,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { AbuseHostnameKind } from '../../abuse/constants/abuse-report.constants';
import { recordAbuseHostnames } from '../../abuse/queries/abuse-hostname.query';
import { CloudflareDomainProvider } from '../../cloudflare/services/cloudflare-domain-provider.service';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { isUniqueViolation } from '../../common/utils/error/database-error.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { addDays, addMilliseconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';
import { CustomDomain } from '../../networking/entities/custom-domain.entity';
import { Exposure } from '../../networking/entities/exposure.entity';
import {
	CUSTOM_DOMAIN_STATE,
	type CustomDomainState,
} from '../../networking/enums/custom-domain-state.enum';
import { ExposureReconciliationQueueService } from '../../networking/services/exposure/exposure-reconciliation-queue.service';
import type { ManagedCustomHostname } from '../../networking/types/networking.types';
import { findLiveActiveBackend } from '../../networking/utils/network-lock.util';
import {
	CUSTOM_DOMAIN_OWNED_ELSEWHERE,
	CUSTOM_DOMAIN_OWNERSHIP_PENDING,
	CUSTOM_DOMAIN_RECONCILER,
	CUSTOM_DOMAIN_VERIFICATION_DAYS,
} from '../constants/custom-domain.constants';
import { dueCustomDomains } from '../queries/due-custom-domain.query';
import { releaseUnverifiedCustomDomains } from '../queries/expired-custom-domain.query';
import { CustomDomainOwnershipService } from './custom-domain-ownership.service';

const PROVIDER_ERROR_SEPARATOR = '; ';
const ACTIVE_PROVIDER_STATUS = 'active';
const TERMINAL_PROVIDER_STATUSES = new Set([
	'blocked',
	'deleted',
	'moved',
	'pending_blocked',
]);

function observedDomainState(
	managed: ManagedCustomHostname
): CustomDomainState {
	if (
		managed.hostnameStatus === ACTIVE_PROVIDER_STATUS &&
		managed.certificateStatus === ACTIVE_PROVIDER_STATUS
	) {
		return CUSTOM_DOMAIN_STATE.ACTIVE;
	}
	const terminal =
		managed.errors.length > 0 &&
		Boolean(
			managed.hostnameStatus &&
				TERMINAL_PROVIDER_STATUSES.has(managed.hostnameStatus)
		);
	return terminal ? CUSTOM_DOMAIN_STATE.FAILED : CUSTOM_DOMAIN_STATE.VALIDATING;
}

function applyObservation(
	domain: CustomDomain,
	managed: ManagedCustomHostname,
	originHostname: string,
	observedAt: Date
): void {
	const state = observedDomainState(managed);
	domain.providerId = managed.id;
	domain.providerHostnameStatus = managed.hostnameStatus;
	domain.certificateStatus = managed.certificateStatus;
	domain.originHostname = originHostname;
	domain.verificationRecords = managed.verificationRecords;
	domain.observedGeneration = domain.desiredGeneration;
	domain.lastSynchronizedAt = observedAt;
	domain.lastError =
		managed.errors
			.join(PROVIDER_ERROR_SEPARATOR)
			.slice(0, NETWORKING_LIMITS.maximumErrorLength) || null;
	domain.state = state;
	domain.activatedAt =
		state === CUSTOM_DOMAIN_STATE.ACTIVE
			? (domain.activatedAt ?? observedAt)
			: null;
	if (state === CUSTOM_DOMAIN_STATE.ACTIVE) domain.verificationExpiresAt = null;
}

@Injectable()
export class CustomDomainReconcilerService {
	private readonly logger = new Logger(CustomDomainReconcilerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly provider: CloudflareDomainProvider,
		private readonly exposureQueue: ExposureReconciliationQueueService,
		private readonly locks: RedisLockProvider,
		private readonly ownership: CustomDomainOwnershipService
	) {}

	async reconcileDue(): Promise<void> {
		if (!this.provider.isConfigured()) return;
		await this.locks.runExclusive(
			CUSTOM_DOMAIN_RECONCILER.lockKey,
			CUSTOM_DOMAIN_RECONCILER.lockTtlSeconds,
			() =>
				RequestContext.create(this.entityManager, () => this.reconcileBatch())
		);
	}

	private async reconcileBatch(): Promise<void> {
		await releaseUnverifiedCustomDomains(this.entityManager);
		const now = await databaseNow(this.entityManager);
		const domains = await dueCustomDomains(this.entityManager, {
			validatingBefore: addMilliseconds(
				now,
				-CUSTOM_DOMAIN_RECONCILER.validatingRefreshMilliseconds
			),
			refreshBefore: addMilliseconds(
				now,
				-CUSTOM_DOMAIN_RECONCILER.refreshMilliseconds
			),
			limit: CUSTOM_DOMAIN_RECONCILER.batchSize,
		});
		for (const domain of domains) {
			scopedAbortSignal()?.throwIfAborted();
			try {
				await this.reconcile(domain.id);
			} catch (error) {
				scopedAbortSignal()?.throwIfAborted();
				await this.recordFailure(domain.id, domain.desiredGeneration, error);
			}
		}
	}

	private async reconcile(domainId: string): Promise<void> {
		const domain = await this.entityManager.findOne(CustomDomain, {
			id: domainId,
		});
		if (!domain) return;
		const generation = domain.desiredGeneration;
		const exposure = await this.entityManager.findOne(Exposure, {
			id: domain.exposureId,
		});
		if (domain.state === CUSTOM_DOMAIN_STATE.DELETING) {
			if (domain.ownershipVerifiedAt !== null || domain.providerId !== null) {
				await this.provider.remove(
					domain.providerId,
					domain.hostname,
					domain.id,
					domain.exposureId
				);
			}
			await this.completeDeletion(domain.id, generation, exposure);
			return;
		}
		if (domain.ownershipVerifiedAt === null) {
			await this.verifyOwnership(domain, generation);
			return;
		}
		const originHostname = exposure?.originHostname;
		if (!exposure || !originHostname) {
			await this.deferDomain(domain.id, generation);
			return;
		}
		const now = await databaseNow(this.entityManager);
		const activeBackend = await findLiveActiveBackend(
			this.entityManager,
			exposure,
			now
		);
		if (!activeBackend) {
			await this.deferDomain(domain.id, generation);
			return;
		}
		const managed = await this.provider.ensure(
			domain.hostname,
			originHostname,
			domain.id,
			domain.exposureId
		);
		await this.entityManager.transactional(
			async (manager) => {
				const current = await manager.findOne(
					CustomDomain,
					{ id: domain.id },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!current || current.desiredGeneration !== generation) return;
				const wasActive = current.state === CUSTOM_DOMAIN_STATE.ACTIVE;
				applyObservation(
					current,
					managed,
					originHostname,
					await databaseNow(manager)
				);
				const active = current.state === CUSTOM_DOMAIN_STATE.ACTIVE;
				if (wasActive !== active) {
					await this.exposureQueue.enqueue(
						manager,
						exposure.id,
						exposure.generation
					);
				}
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async completeDeletion(
		domainId: string,
		generation: number,
		exposure: Exposure | null
	): Promise<void> {
		await this.entityManager.transactional(
			async (manager) => {
				const domain = await manager.findOne(
					CustomDomain,
					{ id: domainId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (
					!domain ||
					domain.desiredGeneration !== generation ||
					domain.state !== CUSTOM_DOMAIN_STATE.DELETING
				)
					return;
				manager.remove(domain);
				if (!exposure) return;
				await this.exposureQueue.enqueue(
					manager,
					exposure.id,
					exposure.generation
				);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async verifyOwnership(
		domain: CustomDomain,
		generation: number
	): Promise<void> {
		if (!(await this.ownership.published(domain))) {
			await this.deferDomain(
				domain.id,
				generation,
				CUSTOM_DOMAIN_OWNERSHIP_PENDING
			);
			return;
		}
		try {
			await this.entityManager.transactional(
				async (manager) => {
					const current = await manager.findOne(
						CustomDomain,
						{ id: domain.id },
						{ lockMode: LockMode.PESSIMISTIC_WRITE }
					);
					if (
						!current ||
						current.desiredGeneration !== generation ||
						current.ownershipVerifiedAt !== null
					)
						return;
					const verifiedAt = await databaseNow(manager);
					manager.assign(current, {
						ownershipVerifiedAt: verifiedAt,
						verificationExpiresAt: addDays(
							verifiedAt,
							CUSTOM_DOMAIN_VERIFICATION_DAYS
						),
						lastError: null,
						lastSynchronizedAt: null,
					});
					await manager.flush();
					await recordAbuseHostnames(manager, [
						{
							hostname: current.hostname,
							kind: AbuseHostnameKind.CUSTOM_DOMAIN,
							sandboxId: current.sandboxId,
							organizationId: current.organizationId,
							exposureId: current.exposureId,
						},
					]);
				},
				{ propagation: TransactionPropagation.REQUIRED }
			);
		} catch (error) {
			if (!isUniqueViolation(error)) throw error;
			await this.deferDomain(
				domain.id,
				generation,
				CUSTOM_DOMAIN_OWNED_ELSEWHERE
			);
		}
	}

	private async deferDomain(
		domainId: string,
		generation: number,
		reason?: string
	): Promise<void> {
		const deferredAt = await databaseNow(this.entityManager);
		await this.entityManager.nativeUpdate(
			CustomDomain,
			{ id: domainId, desiredGeneration: generation },
			{
				updatedAt: deferredAt,
				lastSynchronizedAt: deferredAt,
				...(reason === undefined ? {} : { lastError: reason }),
			}
		);
	}

	private async recordFailure(
		domainId: string,
		generation: number,
		error: unknown
	): Promise<void> {
		const message = errorMessage(error).slice(
			0,
			NETWORKING_LIMITS.maximumErrorLength
		);
		this.logger.warn(
			`Custom domain ${domainId} reconciliation failed: ${message}`
		);
		const failedAt = await databaseNow(this.entityManager);
		await this.entityManager.nativeUpdate(
			CustomDomain,
			{ id: domainId, desiredGeneration: generation },
			{
				lastError: message,
				lastSynchronizedAt: failedAt,
				updatedAt: failedAt,
			}
		);
	}
}
