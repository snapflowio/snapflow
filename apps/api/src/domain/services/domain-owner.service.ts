/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DomainOwnerKind } from '@snapflow/schemas/domain/enums/domain-owner-kind.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { SERVICE_ROUTE_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import {
	assertServiceTargetPort,
	assertUserExposureTargetPort,
} from '../../networking/utils/exposure/user-exposure-target-port.util';
import { SandboxService } from '../../sandbox/services/core/sandbox.service';
import { ServiceService } from '../../service/services/service.service';
import type { Domain } from '../entities/domain.entity';
import { DOMAIN_ERRORS } from '../exceptions/domain.exception';
import type { DomainHostOwner } from './domain-host.service';

export type DomainOwnerReference = Pick<Domain, 'serviceId' | 'sandboxId'>;

export interface DomainOwner extends DomainHostOwner, DomainOwnerReference {
	ownerKind: DomainOwnerKind;
	assertPort: ((port: number) => void) | null;
}

@Injectable()
export class DomainOwnerService {
	constructor(
		private readonly services: ServiceService,
		private readonly sandboxes: SandboxService
	) {}

	lock(
		manager: EntityManager,
		organizationId: string,
		{ serviceId, sandboxId }: DomainOwnerReference
	): Promise<DomainOwner> {
		if (serviceId) return this.service(manager, organizationId, serviceId);
		if (sandboxId) return this.sandbox(manager, organizationId, sandboxId);
		throw DOMAIN_ERRORS.notFound();
	}

	async sandboxId(
		manager: EntityManager,
		organizationId: string,
		sandboxIdOrName: string
	): Promise<string> {
		const { id } = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			organizationId,
			false,
			manager
		);
		return id;
	}

	private async service(
		manager: EntityManager,
		organizationId: string,
		serviceId: string
	): Promise<DomainOwner> {
		const { appName, kind } = await this.services.require(
			manager,
			organizationId,
			serviceId,
			LockMode.PESSIMISTIC_WRITE
		);
		await lockAdvisoryKey(manager, serviceId, SERVICE_ROUTE_LOCK_NAMESPACE);
		return {
			organizationId,
			ownerKind: DomainOwnerKind.SERVICE,
			serviceId,
			sandboxId: null,
			appName,
			assertPort: kind === ServiceKind.COMPOSE ? null : assertServiceTargetPort,
		};
	}

	private async sandbox(
		manager: EntityManager,
		organizationId: string,
		sandboxId: string
	): Promise<DomainOwner> {
		const id = await this.sandboxId(manager, organizationId, sandboxId);
		await lockAdvisoryKey(manager, id, SERVICE_ROUTE_LOCK_NAMESPACE);
		return {
			organizationId,
			ownerKind: DomainOwnerKind.SANDBOX,
			serviceId: null,
			sandboxId: id,
			appName: null,
			assertPort: assertUserExposureTargetPort,
		};
	}
}
