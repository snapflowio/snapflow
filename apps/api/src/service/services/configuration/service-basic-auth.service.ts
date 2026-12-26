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
import { SERVICE_BASIC_AUTH_LIMITS } from '@snapflow/schemas/service/constants/service-basic-auth.constants';
import { hash } from 'bcryptjs';
import { BASIC_AUTH_BCRYPT_COST } from '../../constants/service.constants';
import type {
	CreateServiceBasicAuthDto,
	UpdateServiceBasicAuthDto,
} from '../../dto/service-basic-auth.dto';
import { ServiceBasicAuth } from '../../entities/service-basic-auth.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import {
	type LockedServiceChild,
	lockServiceChild,
} from '../../utils/service-child.util';
import { ServiceRoutingNotifier } from '../runtime/service-routing-notifier.service';
import { ServiceService } from '../service.service';

@Injectable()
export class ServiceBasicAuthService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly routing: ServiceRoutingNotifier
	) {}

	list(
		manager: EntityManager,
		organizationId: string,
		serviceId: string
	): Promise<ServiceBasicAuth[]> {
		return manager.find(
			ServiceBasicAuth,
			{ organizationId, serviceId },
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
	}

	listForService(
		organizationId: string,
		serviceId: string
	): Promise<ServiceBasicAuth[]> {
		return this.list(this.entityManager, organizationId, serviceId);
	}

	async create(
		organizationId: string,
		serviceId: string,
		input: CreateServiceBasicAuthDto
	): Promise<ServiceBasicAuth> {
		return this.createHashed(organizationId, serviceId, {
			username: input.username,
			passwordHash: await hash(input.password, BASIC_AUTH_BCRYPT_COST),
		});
	}

	createHashed(
		organizationId: string,
		serviceId: string,
		input: Pick<ServiceBasicAuth, 'username' | 'passwordHash'>
	): Promise<ServiceBasicAuth> {
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			const credentials = await this.list(manager, organizationId, service.id);
			if (
				credentials.length >=
				SERVICE_BASIC_AUTH_LIMITS.MAXIMUM_USERS_PER_SERVICE
			) {
				throw SERVICE_ERRORS.tooManyBasicAuthUsers();
			}
			if (credentials.some(({ username }) => username === input.username)) {
				throw SERVICE_ERRORS.basicAuthUsernameTaken();
			}
			const credential = manager.create(ServiceBasicAuth, {
				id: randomUUID(),
				organizationId,
				serviceId: service.id,
				username: input.username,
				passwordHash: input.passwordHash,
			});
			await manager.flush();
			await this.routing.changed(manager, service);
			return credential;
		});
	}

	async update(
		organizationId: string,
		basicAuthId: string,
		input: UpdateServiceBasicAuthDto
	): Promise<ServiceBasicAuth> {
		const passwordHash =
			input.password === undefined
				? undefined
				: await hash(input.password, BASIC_AUTH_BCRYPT_COST);
		return this.entityManager.transactional(async (manager) => {
			const { service, child: credential } = await this.lock(
				manager,
				organizationId,
				basicAuthId
			);
			if (
				input.username !== undefined &&
				input.username !== credential.username
			) {
				const taken = await manager.count(ServiceBasicAuth, {
					serviceId: credential.serviceId,
					username: input.username,
				});
				if (taken > 0) throw SERVICE_ERRORS.basicAuthUsernameTaken();
				credential.username = input.username;
			}
			credential.passwordHash = passwordHash ?? credential.passwordHash;
			await manager.flush();
			await this.routing.changed(manager, service);
			return credential;
		});
	}

	remove(organizationId: string, basicAuthId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const { service, child: credential } = await this.lock(
				manager,
				organizationId,
				basicAuthId
			);
			await manager.remove(credential).flush();
			await this.routing.changed(manager, service);
		});
	}

	private lock(
		manager: EntityManager,
		organizationId: string,
		basicAuthId: string
	): Promise<LockedServiceChild<ServiceBasicAuth>> {
		return lockServiceChild(manager, this.services, {
			entity: ServiceBasicAuth,
			where: { id: basicAuthId, organizationId },
			notFound: SERVICE_ERRORS.basicAuthNotFound,
		});
	}
}
