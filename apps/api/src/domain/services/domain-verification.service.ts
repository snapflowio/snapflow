/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { DomainVerificationState } from '@snapflow/schemas/domain/enums/domain-verification-state.enum';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { forEachConcurrently } from '../../common/utils/concurrency/for-each-concurrently.util';
import { isUniqueViolation } from '../../common/utils/error/database-error.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';
import { ManagedHostnameService } from '../../networking/services/managed-hostname.service';
import type { ManagedCustomHostname } from '../../networking/types/networking.types';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import {
	DOMAIN_MESSAGES_API,
	DOMAIN_VERIFIER,
} from '../constants/domain.constants';
import { Domain } from '../entities/domain.entity';
import { findCompetingClaims } from '../queries/domain-host-claim.query';
import { dueDomainIds } from '../queries/due-domain.query';
import { domainStateWebhook } from '../utils/domain-webhook.util';
import { DomainOwnershipService } from './domain-ownership.service';
import { DomainRoutingService } from './domain-routing.service';

const PROVIDER_ERROR_SEPARATOR = '; ';
const ACTIVE_PROVIDER_STATUS = 'active';
const TERMINAL_PROVIDER_STATUSES: ReadonlySet<string> = new Set([
	'blocked',
	'deleted',
	'moved',
	'pending_blocked',
]);

function observedState(
	managed: ManagedCustomHostname
): DomainVerificationState {
	if (
		managed.hostnameStatus === ACTIVE_PROVIDER_STATUS &&
		managed.certificateStatus === ACTIVE_PROVIDER_STATUS
	) {
		return DomainVerificationState.ACTIVE;
	}
	const terminal =
		managed.errors.length > 0 &&
		Boolean(
			managed.hostnameStatus &&
				TERMINAL_PROVIDER_STATUSES.has(managed.hostnameStatus)
		);
	return terminal
		? DomainVerificationState.FAILED
		: DomainVerificationState.VALIDATING;
}

function truncatedError(message: string): string | null {
	return message.slice(0, NETWORKING_LIMITS.maximumErrorLength) || null;
}

type CheckedDomain = Pick<Domain, 'id' | 'host' | 'ownershipToken'>;

function unchanged({ id, host, ownershipToken }: CheckedDomain) {
	return { id, host, ownershipToken };
}

@Injectable()
export class DomainVerificationService {
	private readonly logger = new Logger(DomainVerificationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly managedHostnames: ManagedHostnameService,
		private readonly ownership: DomainOwnershipService,
		private readonly routing: DomainRoutingService
	) {}

	isAvailable(): boolean {
		return this.managedHostnames.isAvailable();
	}

	async reconcileDue(): Promise<void> {
		if (!this.isAvailable()) return;
		await RequestContext.create(this.entityManager, () =>
			this.reconcileBatch()
		);
	}

	async reconcile(domainId: string): Promise<void> {
		const domain = await this.entityManager
			.fork()
			.findOne(Domain, { id: domainId });
		if (!domain) return;
		try {
			await this.check(domain);
		} catch (error) {
			await this.recordFailure(domain, error);
		}
	}

	private async reconcileBatch(): Promise<void> {
		await forEachConcurrently(
			await dueDomainIds(this.entityManager),
			DOMAIN_VERIFIER.concurrency,
			async (domainId) => {
				scopedAbortSignal()?.throwIfAborted();
				await this.reconcile(domainId);
			}
		);
	}

	private async check(domain: Domain): Promise<void> {
		if (domain.ownershipVerifiedAt === null) {
			await this.verifyOwnership(domain);
			return;
		}
		if (!domain.originHostname) return;
		await this.applyObservation(
			domain,
			await this.managedHostnames.ensureCustomHostname(
				domain.organizationId,
				domain.host,
				domain.originHostname
			)
		);
	}

	private async verifyOwnership(domain: Domain): Promise<void> {
		if (!(await this.ownership.published(domain))) {
			await this.touch(domain, DOMAIN_MESSAGES_API.ownershipPending);
			return;
		}
		const withdrawn = await this.withdrawnClaims(domain);
		try {
			await this.entityManager.fork().transactional(async (manager) => {
				await this.routing.lockOwners(manager, [domain, ...withdrawn]);
				const current = await this.lockUnchanged(manager, domain);
				if (!current || current.ownershipVerifiedAt !== null) return;
				const verifiedAt = await databaseNow(manager);
				const revoked = await this.revoke(manager, withdrawn, verifiedAt);
				manager.assign(current, {
					ownershipVerifiedAt: verifiedAt,
					verificationState: DomainVerificationState.VALIDATING,
					verificationStartedAt: verifiedAt,
					lastError: null,
					lastSynchronizedAt: null,
				});
				await manager.flush();
				for (const changed of [current, ...revoked]) {
					await this.routing.syncOwner(manager, changed);
				}
			});
		} catch (error) {
			if (!isUniqueViolation(error)) throw error;
			await this.touch(domain, DOMAIN_MESSAGES_API.ownedElsewhere);
		}
	}

	private async withdrawnClaims(domain: Domain): Promise<Domain[]> {
		const claims = await findCompetingClaims(this.entityManager.fork(), domain);
		const withdrawn: Domain[] = [];
		for (const claim of claims) {
			if (!(await this.ownership.published(claim))) withdrawn.push(claim);
		}
		return withdrawn;
	}

	private async revoke(
		manager: EntityManager,
		claims: readonly Domain[],
		revokedAt: Date
	): Promise<Domain[]> {
		if (claims.length === 0) return [];
		const revoked = await manager.find(
			Domain,
			{ $or: claims.map(unchanged), ownershipVerifiedAt: { $ne: null } },
			{
				lockMode: LockMode.PESSIMISTIC_WRITE,
				orderBy: { id: QueryOrder.ASC },
			}
		);
		for (const claim of revoked) {
			manager.assign(claim, {
				ownershipVerifiedAt: null,
				verificationState: DomainVerificationState.PENDING,
				verificationStartedAt: revokedAt,
				providerId: null,
				providerHostnameStatus: null,
				certificateStatus: null,
				verificationRecords: [],
				activatedAt: null,
				lastSynchronizedAt: revokedAt,
				lastError: DOMAIN_MESSAGES_API.ownershipLost,
			});
		}
		await manager.flush();
		return revoked;
	}

	private async applyObservation(
		checked: Domain,
		managed: ManagedCustomHostname
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const domain = await this.lockUnchanged(manager, checked);
			if (!domain?.ownershipVerifiedAt) return;
			const previous = domain.verificationState;
			const state = observedState(managed);
			const observedAt = await databaseNow(manager);
			manager.assign(domain, {
				providerId: managed.id,
				providerHostnameStatus: managed.hostnameStatus,
				certificateStatus: managed.certificateStatus,
				verificationRecords: managed.verificationRecords,
				verificationState: state,
				lastSynchronizedAt: observedAt,
				lastError: truncatedError(
					managed.errors.join(PROVIDER_ERROR_SEPARATOR)
				),
				activatedAt:
					state === DomainVerificationState.ACTIVE
						? (domain.activatedAt ?? observedAt)
						: null,
			});
			await manager.flush();
			if (state === previous) return;
			const webhook = domainStateWebhook(domain);
			if (webhook) await publishWebhook(manager, webhook);
		});
	}

	private lockUnchanged(
		manager: EntityManager,
		domain: CheckedDomain
	): Promise<Domain | null> {
		return manager.findOne(Domain, unchanged(domain), {
			lockMode: LockMode.PESSIMISTIC_WRITE,
		});
	}

	private async touch(domain: CheckedDomain, lastError: string): Promise<void> {
		const manager = this.entityManager.fork();
		const lastSynchronizedAt = await databaseNow(manager);
		await manager.nativeUpdate(Domain, unchanged(domain), {
			lastSynchronizedAt,
			lastError,
		});
	}

	private async recordFailure(domain: Domain, error: unknown): Promise<void> {
		scopedAbortSignal()?.throwIfAborted();
		const message = errorMessage(error);
		this.logger.warn(`Domain ${domain.id} verification failed: ${message}`);
		await this.touch(domain, truncatedError(message) ?? message);
	}
}
