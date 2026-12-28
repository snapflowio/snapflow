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
import { SERVICE_REDIRECT_LIMITS } from '@snapflow/schemas/service/constants/service-redirect.constants';
import { redirectProgramSize } from '../../../networking/utils/edge/redirect-pattern.util';
import { SERVICE_REDIRECT_MAXIMUM_PROGRAM_SIZE } from '../../constants/service.constants';
import type {
	CreateServiceRedirectDto,
	UpdateServiceRedirectDto,
} from '../../dto/service-redirect.dto';
import { ServiceRedirect } from '../../entities/service-redirect.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import {
	type LockedServiceChild,
	lockServiceChild,
} from '../../utils/service-child.util';
import { ServiceRoutingNotifier } from '../runtime/service-routing-notifier.service';
import { ServiceService } from '../service.service';

function assertPatternsFit(redirects: readonly { regex: string }[]): void {
	const size = redirects.reduce(
		(total, { regex }) => total + (redirectProgramSize(regex) ?? 0),
		0
	);
	if (size > SERVICE_REDIRECT_MAXIMUM_PROGRAM_SIZE) {
		throw SERVICE_ERRORS.redirectsTooComplex();
	}
}

@Injectable()
export class ServiceRedirectService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly routing: ServiceRoutingNotifier
	) {}

	list(
		manager: EntityManager,
		organizationId: string,
		serviceId: string
	): Promise<ServiceRedirect[]> {
		return manager.find(
			ServiceRedirect,
			{ organizationId, serviceId },
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
	}

	listForService(
		organizationId: string,
		serviceId: string
	): Promise<ServiceRedirect[]> {
		return this.list(this.entityManager, organizationId, serviceId);
	}

	create(
		organizationId: string,
		serviceId: string,
		input: CreateServiceRedirectDto
	): Promise<ServiceRedirect> {
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			const redirects = await this.list(manager, organizationId, service.id);
			if (
				redirects.length >=
				SERVICE_REDIRECT_LIMITS.MAXIMUM_REDIRECTS_PER_SERVICE
			) {
				throw SERVICE_ERRORS.tooManyRedirects();
			}
			assertPatternsFit([...redirects, input]);
			const redirect = manager.create(ServiceRedirect, {
				id: randomUUID(),
				organizationId,
				serviceId: service.id,
				regex: input.regex,
				replacement: input.replacement,
				permanent: input.permanent,
			});
			await manager.flush();
			await this.routing.changed(manager, service);
			return redirect;
		});
	}

	update(
		organizationId: string,
		redirectId: string,
		input: UpdateServiceRedirectDto
	): Promise<ServiceRedirect> {
		return this.entityManager.transactional(async (manager) => {
			const { service, child: redirect } = await this.lock(
				manager,
				organizationId,
				redirectId
			);
			redirect.regex = input.regex ?? redirect.regex;
			redirect.replacement = input.replacement ?? redirect.replacement;
			redirect.permanent = input.permanent ?? redirect.permanent;
			if (input.regex !== undefined) {
				assertPatternsFit(await this.list(manager, organizationId, service.id));
			}
			await manager.flush();
			await this.routing.changed(manager, service);
			return redirect;
		});
	}

	remove(organizationId: string, redirectId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const { service, child: redirect } = await this.lock(
				manager,
				organizationId,
				redirectId
			);
			await manager.remove(redirect).flush();
			await this.routing.changed(manager, service);
		});
	}

	private lock(
		manager: EntityManager,
		organizationId: string,
		redirectId: string
	): Promise<LockedServiceChild<ServiceRedirect>> {
		return lockServiceChild(manager, this.services, {
			entity: ServiceRedirect,
			where: { id: redirectId, organizationId },
			notFound: SERVICE_ERRORS.redirectNotFound,
		});
	}
}
