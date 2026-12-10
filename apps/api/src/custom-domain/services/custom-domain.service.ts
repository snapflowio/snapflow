/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from '@nestjs/common';
import { CloudflareErrorCode } from '../../cloudflare/enums/cloudflare-error-code.enum';
import { CloudflareZoneService } from '../../cloudflare/services/cloudflare-zone.service';
import { apiError } from '../../common/utils/error/api-error.util';
import { isUniqueViolation } from '../../common/utils/error/database-error.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { registrableDomain } from '../../common/utils/registrable-domain.util';
import { addDays, toIsoStringOrNull } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { CustomDomain } from '../../networking/entities/custom-domain.entity';
import { Exposure } from '../../networking/entities/exposure.entity';
import { CUSTOM_DOMAIN_STATE } from '../../networking/enums/custom-domain-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../../networking/enums/exposure-desired-state.enum';
import { NETWORK_PROTOCOL } from '../../networking/enums/network-protocol.enum';
import { Organization } from '../../organization/entities/organization.entity';
import { SandboxService } from '../../sandbox/services/sandbox/sandbox.service';
import {
	CUSTOM_DOMAIN_LIMITS,
	CUSTOM_DOMAIN_OWNERSHIP_DAYS,
} from '../constants/custom-domain.constants';
import type {
	CreateCustomDomainDto,
	CustomDomainDto,
	CustomDomainPageDto,
} from '../dto/custom-domain.dto';
import { CustomDomainErrorCode } from '../enums/custom-domain-error-code.enum';
import {
	normalizeCustomDomain,
	ownershipRecord,
} from '../utils/custom-domain.util';

@Injectable()
export class CustomDomainService {
	private readonly logger = new Logger(CustomDomainService.name);
	private readonly reservedDomains: string[];

	constructor(
		private readonly entityManager: EntityManager,
		private readonly zone: CloudflareZoneService,
		private readonly sandboxes: SandboxService,
		config: TypedConfigService
	) {
		const snapflowSites = [
			config.get('apiUrl'),
			config.get('websiteUrl'),
			config.get('adminUrl'),
		].flatMap((url) => {
			const site = url ? registrableDomain(new URL(url).hostname) : null;
			return site ? [site] : [];
		});
		const platformDomain = config.get('networking.platformDomain');
		this.reservedDomains = [
			...new Set([
				...snapflowSites,
				...(platformDomain ? [platformDomain] : []),
			]),
		];
	}

	async create(
		organizationId: string,
		sandboxId: string,
		exposureId: string,
		input: CreateCustomDomainDto,
		manager?: EntityManager
	): Promise<CustomDomainDto> {
		const cnameTarget = await this.requireConfiguration();
		const hostname = normalizeCustomDomain(input.hostname, [
			...this.reservedDomains,
			cnameTarget,
		]);
		try {
			const persist = async (entityManager: EntityManager) => {
				const sandbox = await this.sandboxes.findOneByIdOrName(
					sandboxId,
					organizationId,
					false,
					entityManager
				);
				const exposure = await entityManager.findOne(Exposure, {
					id: exposureId,
					organizationId,
					sandboxId: sandbox.id,
					protocol: NETWORK_PROTOCOL.HTTP,
					desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
				});
				if (!exposure)
					throw new NotFoundException(
						apiError(
							CustomDomainErrorCode.HTTP_EXPOSURE_NOT_FOUND,
							`HTTP exposure ${exposureId} was not found on this sandbox. Expose an HTTP port on the sandbox first, then attach the domain to it.`
						)
					);
				await this.assertWithinLimits(entityManager, organizationId);
				const now = await databaseNow(entityManager);
				const domain = entityManager.create(CustomDomain, {
					id: randomUUID(),
					organizationId,
					sandboxId: sandbox.id,
					exposureId: exposure.id,
					hostname,
					state: CUSTOM_DOMAIN_STATE.PENDING,
					ownershipToken: randomUUID(),
					ownershipVerifiedAt: null,
					desiredGeneration: 1,
					observedGeneration: 0,
					providerId: null,
					providerHostnameStatus: null,
					certificateStatus: null,
					originHostname: exposure.originHostname,
					verificationRecords: [],
					activatedAt: null,
					verificationExpiresAt: addDays(now, CUSTOM_DOMAIN_OWNERSHIP_DAYS),
					lastSynchronizedAt: null,
					deletionRequestedAt: null,
					lastError: null,
					createdAt: now,
					updatedAt: now,
				});
				entityManager.persist(domain);
				await entityManager.flush();
				return domain;
			};
			const domain = await (manager
				? persist(manager)
				: this.entityManager.transactional(persist, {
						propagation: TransactionPropagation.REQUIRED,
					}));
			return this.toDto(domain, cnameTarget);
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new ConflictException(
					apiError(
						CustomDomainErrorCode.ALREADY_RESERVED,
						'This organization already added this custom domain. Remove it from the other sandbox first or choose another hostname.'
					)
				);
			}
			throw error;
		}
	}

	private async assertWithinLimits(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		await manager.findOneOrFail(
			Organization,
			{ id: organizationId },
			{ fields: ['id'], lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const [total, unverified] = await Promise.all([
			manager.count(CustomDomain, { organizationId }),
			manager.count(CustomDomain, {
				organizationId,
				ownershipVerifiedAt: null,
			}),
		]);
		if (total >= CUSTOM_DOMAIN_LIMITS.perOrganization) {
			throw new ConflictException(
				apiError(
					CustomDomainErrorCode.LIMIT_REACHED,
					`An organization can have at most ${CUSTOM_DOMAIN_LIMITS.perOrganization} custom domains. Remove unused domains first.`
				)
			);
		}
		if (unverified >= CUSTOM_DOMAIN_LIMITS.unverifiedPerOrganization) {
			throw new ConflictException(
				apiError(
					CustomDomainErrorCode.LIMIT_REACHED,
					`An organization can have at most ${CUSTOM_DOMAIN_LIMITS.unverifiedPerOrganization} custom domains awaiting ownership verification. Publish their TXT records or remove them first.`
				)
			);
		}
	}

	async list(
		organizationId: string,
		sandboxId: string,
		exposureId: string,
		limit: number,
		cursor?: string
	): Promise<CustomDomainPageDto> {
		const cnameTarget = await this.reachableCnameTarget();
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxId,
			organizationId
		);
		const page = await findCursorPage(this.entityManager, CustomDomain, {
			where: { organizationId, sandboxId: sandbox.id, exposureId },
			orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC },
			limit,
			cursor,
		});
		return {
			...page,
			items: page.items.map((domain) => this.toDto(domain, cnameTarget)),
		};
	}

	async remove(
		organizationId: string,
		sandboxId: string,
		exposureId: string,
		domainId: string
	): Promise<void> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxId,
			organizationId
		);
		await this.entityManager.transactional(
			async (manager) => {
				const domain = await manager.findOne(
					CustomDomain,
					{
						id: domainId,
						organizationId,
						sandboxId: sandbox.id,
						exposureId,
					},
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!domain)
					throw new NotFoundException(
						apiError(
							CustomDomainErrorCode.NOT_FOUND,
							'The custom domain was not found. Check the domain ID; it may have been removed.'
						)
					);
				if (domain.state === CUSTOM_DOMAIN_STATE.DELETING) return;
				domain.state = CUSTOM_DOMAIN_STATE.DELETING;
				domain.desiredGeneration += 1;
				domain.deletionRequestedAt = await databaseNow(manager);
				domain.lastError = null;
				domain.lastSynchronizedAt = null;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private requireConfiguration(): Promise<string> {
		if (!this.zone.isConfigured()) {
			throw new ServiceUnavailableException(
				apiError(
					CloudflareErrorCode.INGRESS_UNAVAILABLE,
					'Custom domains are not available right now. Try again later; if it keeps happening, contact support@snapflow.io.'
				)
			);
		}
		return this.zone.customHostnameTarget();
	}

	private async reachableCnameTarget(): Promise<string | null> {
		if (!this.zone.isConfigured()) return null;
		try {
			return await this.zone.customHostnameTarget();
		} catch (error) {
			this.logger.warn(
				`Listing custom domains without their CNAME target: ${errorMessage(error)}`
			);
			return null;
		}
	}

	private toDto(
		domain: CustomDomain,
		cnameTarget: string | null
	): CustomDomainDto {
		return {
			id: domain.id,
			exposureId: domain.exposureId,
			hostname: domain.hostname,
			cnameTarget,
			state: domain.state,
			desiredGeneration: domain.desiredGeneration,
			observedGeneration: domain.observedGeneration,
			providerHostnameStatus: domain.providerHostnameStatus,
			certificateStatus: domain.certificateStatus,
			verificationRecords:
				domain.ownershipVerifiedAt === null
					? [ownershipRecord(domain), ...domain.verificationRecords]
					: domain.verificationRecords,
			activatedAt: toIsoStringOrNull(domain.activatedAt),
			verificationExpiresAt: toIsoStringOrNull(domain.verificationExpiresAt),
			lastSynchronizedAt: toIsoStringOrNull(domain.lastSynchronizedAt),
			lastError: domain.lastError,
			createdAt: domain.createdAt.toISOString(),
			updatedAt: domain.updatedAt.toISOString(),
		};
	}
}
