/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { createDefaultBillingBudget } from '../../billing/utils/default-billing-budget.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Organization } from '../entities/organization.entity';
import { OrganizationQuotaTierService } from './organization-quota-tier.service';

@Injectable()
export class OrganizationDefaultsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly quotaTiers: OrganizationQuotaTierService
	) {}

	async initialize(
		manager: EntityManager,
		organization: Organization,
		createdBy: string
	): Promise<void> {
		await this.quotaTiers.initialize(organization, manager);
		createDefaultBillingBudget(manager, {
			organizationId: organization.id,
			createdBy,
			monthlyLimitUsd: this.config.getOrThrow(
				'billing.defaultOrganizationMonthlyBudgetUsd'
			),
			createdAt: await databaseNow(manager),
		});
		await manager.flush();
	}

	initializeById(organizationId: string, createdBy: string): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const organization = await manager.findOneOrFail(Organization, {
				id: organizationId,
			});
			await this.initialize(manager, organization, createdBy);
		});
	}
}
