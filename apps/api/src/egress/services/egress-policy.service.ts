/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { egressStandings } from '../queries/egress-standing.query';
import type { EgressPolicy, EgressTierState } from '../types/egress-tier.types';
import { egressMonthStart, resolveEgressTier } from '../utils/egress-tier.util';

@Injectable()
export class EgressPolicyService {
	constructor(private readonly config: TypedConfigService) {}

	policy(): EgressPolicy {
		return this.config.get('egress');
	}

	async states(
		manager: EntityManager,
		organizationIds: readonly string[]
	): Promise<EgressTierState[]> {
		const now = await databaseNow(manager);
		const policy = this.policy();
		const standings = await egressStandings(
			manager,
			organizationIds,
			egressMonthStart(now)
		);
		return standings.map((standing) =>
			resolveEgressTier(standing, policy, now)
		);
	}

	async state(
		manager: EntityManager,
		organizationId: string
	): Promise<EgressTierState> {
		const [state] = await this.states(manager, [organizationId]);
		if (!state) {
			throw new NotFoundException(`Organization ${organizationId} not found`);
		}
		return state;
	}

	async bandwidthBps(
		manager: EntityManager,
		organizationId: string
	): Promise<number | null> {
		return (await this.state(manager, organizationId)).bandwidthBps;
	}
}
