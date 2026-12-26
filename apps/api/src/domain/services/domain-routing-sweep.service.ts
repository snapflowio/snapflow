/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { keysetRows } from '../../common/utils/pagination/keyset-pages.util';
import { addMilliseconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { DOMAIN_ROUTING_SWEEP } from '../constants/domain.constants';
import { deleteDestroyedSandboxDomains } from '../queries/destroyed-sandbox-domain.query';
import {
	type RoutedService,
	routedServices,
} from '../queries/routed-service.query';
import { DomainRoutingService } from './domain-routing.service';

@Injectable()
export class DomainRoutingSweepService {
	private readonly logger = new Logger(DomainRoutingSweepService.name);
	private sweptAt: Date | null = null;
	private fullySweptAt: Date | null = null;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly routing: DomainRoutingService
	) {}

	async sweep(): Promise<void> {
		await RequestContext.create(this.entityManager, () => this.sweepAll());
	}

	private async sweepAll(): Promise<void> {
		await deleteDestroyedSandboxDomains(this.entityManager);
		const startedAt = await databaseNow(this.entityManager);
		const changedSince = this.changedSince(startedAt);
		if (!(await this.syncAll(changedSince))) return;
		this.sweptAt = startedAt;
		if (!changedSince) this.fullySweptAt = startedAt;
	}

	private changedSince(startedAt: Date): Date | null {
		const { fullSweepMilliseconds, overlapMilliseconds } = DOMAIN_ROUTING_SWEEP;
		if (
			!this.sweptAt ||
			!this.fullySweptAt ||
			addMilliseconds(this.fullySweptAt, fullSweepMilliseconds) <= startedAt
		) {
			return null;
		}
		return addMilliseconds(this.sweptAt, -overlapMilliseconds);
	}

	private async syncAll(changedSince: Date | null): Promise<boolean> {
		let complete = true;
		for await (const service of keysetRows({
			limit: DOMAIN_ROUTING_SWEEP.batchSize,
			load: (afterId: string | null, limit) =>
				routedServices(this.entityManager, { afterId, changedSince, limit }),
			keyOf: ({ id }) => id,
		})) {
			if (!(await this.syncOne(service))) complete = false;
		}
		return complete;
	}

	private async syncOne(service: RoutedService): Promise<boolean> {
		try {
			await this.entityManager
				.fork()
				.transactional((manager) => this.routing.sync(manager, service));
			return true;
		} catch (error) {
			scopedAbortSignal()?.throwIfAborted();
			this.logger.warn(
				`Syncing the routes of service ${service.id} failed: ${errorMessage(error)}`
			);
			return false;
		}
	}
}
