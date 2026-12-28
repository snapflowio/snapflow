/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { QueryOrder } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import type { Service } from '../../service/entities/service.entity';
import { Domain } from '../entities/domain.entity';
import { domainRouteTaken } from '../queries/domain-route.query';
import { DomainHostService } from './domain-host.service';
import { DomainLimitService } from './domain-limit.service';

@Injectable()
export class DomainDuplicationService {
	constructor(
		private readonly hosts: DomainHostService,
		private readonly limits: DomainLimitService
	) {}

	async duplicate(
		manager: EntityManager,
		source: Service,
		copy: Service
	): Promise<void> {
		const domains = await manager.find(
			Domain,
			{
				serviceId: source.id,
			},
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
		const now = await databaseNow(manager);
		const generatedHosts = new Map<string, string>();
		for (const domain of domains) {
			const host = this.copiedHost(domain, copy, generatedHosts);
			const hostFields = await this.hosts.fields(
				manager,
				copy,
				host,
				domain.https,
				now
			);
			await this.limits.assertHostAllowed(
				manager,
				copy.organizationId,
				hostFields
			);
			manager.create(Domain, {
				id: randomUUID(),
				organizationId: copy.organizationId,
				ownerKind: domain.ownerKind,
				serviceId: copy.id,
				path: domain.path,
				internalPath: domain.internalPath,
				stripPath: domain.stripPath,
				port: domain.port,
				noIndex: domain.noIndex,
				enabled:
					domain.enabled &&
					!(await domainRouteTaken(manager, host, domain.path)),
				serviceName: domain.serviceName,
				createdAt: domain.createdAt,
				...hostFields,
			});
			await manager.flush();
		}
	}

	private copiedHost(
		{ certificateType, host }: Domain,
		copy: Service,
		generatedHosts: Map<string, string>
	): string {
		if (certificateType !== DomainCertificateType.PLATFORM) return host;
		const generated = generatedHosts.get(host) ?? this.hosts.generate(copy);
		generatedHosts.set(host, generated);
		return generated;
	}
}
