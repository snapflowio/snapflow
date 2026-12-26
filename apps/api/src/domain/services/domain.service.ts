/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { CursorPageQuery } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { DOMAIN_LIMITS } from '@snapflow/schemas/domain/constants/domain.constants';
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { DomainOwnerKind } from '@snapflow/schemas/domain/enums/domain-owner-kind.enum';
import { DomainVerificationState } from '@snapflow/schemas/domain/enums/domain-verification-state.enum';
import { isUniqueViolation } from '../../common/utils/error/database-error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { serviceSummaries } from '../../service/queries/service-summary.query';
import { ServiceService } from '../../service/services/service.service';
import {
	DOMAIN_MESSAGES_API,
	DOMAIN_VERIFIER,
} from '../constants/domain.constants';
import {
	type CreateDomainDto,
	type DomainDto,
	type DomainPageDto,
	type DomainValidationDto,
	stripPathInvalid,
	toDomainDto,
	type UpdateDomainDto,
} from '../dto/domain.dto';
import { Domain } from '../entities/domain.entity';
import { DOMAIN_ERRORS } from '../exceptions/domain.exception';
import { normalizeHost } from '../utils/domain-host.util';
import {
	type DomainHostFields,
	DomainHostService,
} from './domain-host.service';
import { DomainLimitService } from './domain-limit.service';
import {
	type DomainOwner,
	type DomainOwnerReference,
	DomainOwnerService,
} from './domain-owner.service';
import { DomainRoutingService } from './domain-routing.service';
import { DomainVerificationService } from './domain-verification.service';

const CREATION_ORDER = {
	createdAt: QueryOrder.ASC,
	id: QueryOrder.ASC,
} as const;

function dueForValidation(
	domain: Pick<Domain, 'ownershipVerifiedAt' | 'lastSynchronizedAt'>,
	now: Date
): boolean {
	return (
		domain.ownershipVerifiedAt === null ||
		domain.lastSynchronizedAt === null ||
		now.getTime() - domain.lastSynchronizedAt.getTime() >=
			DOMAIN_VERIFIER.validatingRefreshMilliseconds
	);
}

function routeConflict(error: unknown): unknown {
	return isUniqueViolation(error) ? DOMAIN_ERRORS.routeTaken() : error;
}

@Injectable()
export class DomainService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly hosts: DomainHostService,
		private readonly limits: DomainLimitService,
		private readonly owners: DomainOwnerService,
		private readonly routing: DomainRoutingService,
		private readonly verification: DomainVerificationService
	) {}

	listForService(
		organizationId: string,
		serviceId: string
	): Promise<DomainDto[]> {
		return this.listOf(organizationId, { serviceId });
	}

	async listForSandbox(
		organizationId: string,
		sandboxIdOrName: string
	): Promise<DomainDto[]> {
		const sandboxId = await this.owners.sandboxId(
			this.entityManager,
			organizationId,
			sandboxIdOrName
		);
		return this.listOf(organizationId, { sandboxId });
	}

	async list(
		organizationId: string,
		{ cursor, limit }: CursorPageQuery,
		scopedServiceIds: readonly string[] | null
	): Promise<DomainPageDto> {
		const page = await findCursorPage(this.entityManager, Domain, {
			where: {
				organizationId,
				ownerKind: DomainOwnerKind.SERVICE,
				...(scopedServiceIds && { serviceId: { $in: [...scopedServiceIds] } }),
			},
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			limit,
			cursor,
		});
		const [services, cnameTarget] = await Promise.all([
			serviceSummaries(
				this.entityManager,
				page.items.flatMap(({ serviceId }) => serviceId ?? [])
			),
			this.hosts.cnameTarget(),
		]);
		return {
			...page,
			items: page.items.flatMap((domain) => {
				const service = domain.serviceId && services.get(domain.serviceId);
				return service
					? [{ ...toDomainDto(domain, cnameTarget), service }]
					: [];
			}),
		};
	}

	async findOne(organizationId: string, domainId: string): Promise<DomainDto> {
		const domain = await this.entityManager.findOne(Domain, {
			id: domainId,
			organizationId,
		});
		if (!domain) throw DOMAIN_ERRORS.notFound();
		return toDomainDto(domain, await this.hosts.cnameTarget());
	}

	async generate(organizationId: string, serviceId: string): Promise<string> {
		const service = await this.services.findOne(organizationId, serviceId);
		return this.hosts.generate(service);
	}

	async create(
		organizationId: string,
		serviceId: string,
		input: CreateDomainDto
	): Promise<DomainDto> {
		return toDomainDto(
			await this.add(organizationId, serviceId, input, true),
			await this.hosts.cnameTarget()
		);
	}

	async createForSandbox(
		organizationId: string,
		sandboxIdOrName: string,
		input: CreateDomainDto
	): Promise<DomainDto> {
		const sandboxId = await this.owners.sandboxId(
			this.entityManager,
			organizationId,
			sandboxIdOrName
		);
		return toDomainDto(
			await this.addTo(
				organizationId,
				{ serviceId: null, sandboxId },
				input,
				true
			),
			await this.hosts.cnameTarget()
		);
	}

	add(
		organizationId: string,
		serviceId: string,
		input: CreateDomainDto,
		enabled: boolean
	): Promise<Domain> {
		return this.addTo(
			organizationId,
			{ serviceId, sandboxId: null },
			input,
			enabled
		);
	}

	async update(
		organizationId: string,
		domainId: string,
		input: UpdateDomainDto
	): Promise<DomainDto> {
		const domain = await this.entityManager
			.transactional(async (manager) => {
				const locked = await this.lock(manager, organizationId, domainId);
				await this.applyUpdate(manager, locked.owner, locked.domain, input);
				await manager.flush();
				await this.routing.syncOwner(manager, locked.owner);
				return locked.domain;
			})
			.catch((error: unknown) => {
				throw routeConflict(error);
			});
		return toDomainDto(domain, await this.hosts.cnameTarget());
	}

	async remove(organizationId: string, domainId: string): Promise<void> {
		await this.entityManager.transactional(async (manager) => {
			const { owner, domain } = await this.lock(
				manager,
				organizationId,
				domainId
			);
			await manager.remove(domain).flush();
			await this.routing.syncOwner(manager, owner);
		});
	}

	async validate(
		organizationId: string,
		domainId: string
	): Promise<DomainValidationDto> {
		const domain = await this.require(
			this.entityManager,
			organizationId,
			domainId
		);
		if (
			domain.certificateType === DomainCertificateType.CUSTOM_HOSTNAME &&
			this.verification.isAvailable() &&
			dueForValidation(domain, await databaseNow(this.entityManager))
		) {
			await this.verification.reconcile(domain.id);
		}
		const checked = await this.require(
			this.entityManager.fork(),
			organizationId,
			domainId
		);
		const isValid =
			checked.verificationState === DomainVerificationState.ACTIVE;
		return {
			isValid,
			error: isValid
				? null
				: (checked.lastError ?? DOMAIN_MESSAGES_API.ownershipPending),
			domain: toDomainDto(checked, await this.hosts.cnameTarget()),
		};
	}

	private async listOf(
		organizationId: string,
		owner: Partial<DomainOwnerReference>
	): Promise<DomainDto[]> {
		const domains = await this.entityManager.find(
			Domain,
			{ organizationId, ...owner },
			{ orderBy: CREATION_ORDER }
		);
		const cnameTarget = await this.hosts.cnameTarget();
		return domains.map((domain) => toDomainDto(domain, cnameTarget));
	}

	private addTo(
		organizationId: string,
		reference: DomainOwnerReference,
		input: CreateDomainDto,
		enabled: boolean
	): Promise<Domain> {
		return this.entityManager
			.transactional(async (manager) => {
				const owner = await this.owners.lock(
					manager,
					organizationId,
					reference
				);
				owner.assertPort?.(input.port);
				const { ownerKind, serviceId, sandboxId } = owner;
				const count = await manager.count(Domain, { serviceId, sandboxId });
				if (count >= DOMAIN_LIMITS.MAXIMUM_DOMAINS_PER_SERVICE) {
					throw DOMAIN_ERRORS.tooManyDomains();
				}
				const created = manager.create(Domain, {
					id: randomUUID(),
					organizationId,
					ownerKind,
					serviceId,
					sandboxId,
					path: input.path,
					internalPath: input.internalPath,
					stripPath: input.stripPath,
					port: input.port,
					noIndex: input.noIndex,
					enabled,
					serviceName: input.serviceName ?? null,
					...(await this.hostFields(manager, owner, input.host, input.https)),
				});
				await manager.flush();
				await this.routing.syncOwner(manager, created);
				return created;
			})
			.catch((error: unknown) => {
				throw routeConflict(error);
			});
	}

	private async applyUpdate(
		manager: EntityManager,
		owner: DomainOwner,
		domain: Domain,
		{ host, https = domain.https, ...settings }: UpdateDomainDto
	): Promise<void> {
		if (settings.port !== undefined) owner.assertPort?.(settings.port);
		if (host !== undefined && normalizeHost(host) !== domain.host) {
			manager.assign(
				domain,
				await this.hostFields(manager, owner, host, https, domain.id)
			);
		} else if (domain.certificateType === DomainCertificateType.PLATFORM) {
			domain.https = https;
		}
		manager.assign(domain, settings, { ignoreUndefined: true });
		if (stripPathInvalid(domain)) throw DOMAIN_ERRORS.stripPathInvalid();
	}

	private async hostFields(
		manager: EntityManager,
		owner: DomainOwner,
		host: string,
		https: boolean,
		replacedDomainId: string | null = null
	): Promise<DomainHostFields> {
		const fields = await this.hosts.fields(
			manager,
			owner,
			host,
			https,
			await databaseNow(manager)
		);
		await this.limits.assertHostAllowed(
			manager,
			owner.organizationId,
			fields,
			replacedDomainId
		);
		return fields;
	}

	private async require(
		manager: EntityManager,
		organizationId: string,
		domainId: string
	): Promise<Domain> {
		const domain = await manager.findOne(Domain, {
			id: domainId,
			organizationId,
		});
		if (!domain) throw DOMAIN_ERRORS.notFound();
		return domain;
	}

	private async lock(
		manager: EntityManager,
		organizationId: string,
		domainId: string
	): Promise<{ owner: DomainOwner; domain: Domain }> {
		const found = await this.require(manager, organizationId, domainId);
		const owner = await this.owners.lock(manager, organizationId, found);
		const domain = await manager.findOne(
			Domain,
			{ id: domainId, organizationId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
		);
		if (!domain) throw DOMAIN_ERRORS.notFound();
		return { owner, domain };
	}
}
