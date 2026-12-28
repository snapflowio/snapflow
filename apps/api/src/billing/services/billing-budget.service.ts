/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Organization } from '../../organization/entities/organization.entity';
import {
	DEFAULT_BUDGET_MODE,
	DEFAULT_BUDGET_WARNING_THRESHOLD_BASIS_POINTS,
} from '../constants/billing.constants';
import {
	BillingBudgetErrorCode,
	UNSAVED_BUDGET_VERSION,
} from '../constants/billing-admission.constants';
import {
	type BillingBudgetDto,
	toBillingBudgetDto,
	type UpdateBillingBudgetDto,
} from '../dto/billing-budget.dto';
import { BillingBudget } from '../entities/billing-budget.entity';
import { BillingErrorCode } from '../enums/billing-error-code.enum';
import { recordBillingBudgetVersion } from '../utils/default-billing-budget.util';

type BudgetEditor = Pick<OrganizationAuthContext, 'organizationId' | 'userId'>;

@Injectable()
export class BillingBudgetService {
	constructor(private readonly entityManager: EntityManager) {}

	async find(organizationId: string): Promise<BillingBudgetDto> {
		const budget = await this.entityManager.findOne(BillingBudget, {
			organizationId,
		});
		if (budget) return toBillingBudgetDto(budget);
		return {
			resourceVersion: UNSAVED_BUDGET_VERSION,
			mode: DEFAULT_BUDGET_MODE,
			warningThresholdBasisPoints:
				DEFAULT_BUDGET_WARNING_THRESHOLD_BASIS_POINTS,
		};
	}

	async update(
		{ organizationId, userId }: BudgetEditor,
		expectedVersion: number,
		input: UpdateBillingBudgetDto
	): Promise<BillingBudgetDto> {
		assertPositive(input.monthlyLimitMicroUsd, 'Monthly budget');
		return this.entityManager.transactional(
			async (manager) => {
				const organization = await manager.findOne(
					Organization,
					{ id: organizationId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!organization) {
					throw new ConflictException({
						code: BillingBudgetErrorCode.ORGANIZATION_NOT_FOUND,
					});
				}
				const current = await manager.findOne(
					BillingBudget,
					{ organizationId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				const currentVersion =
					current?.resourceVersion ?? UNSAVED_BUDGET_VERSION;
				if (currentVersion !== expectedVersion) {
					throw new ConflictException({
						code: BillingBudgetErrorCode.VERSION_CONFLICT,
						message:
							'The spend limits were changed by another request. Check the current values and save again.',
						expectedVersion,
						currentVersion,
					});
				}
				const updatedAt = await databaseNow(manager);
				const budget =
					current ??
					manager.create(BillingBudget, {
						organizationId,
						resourceVersion: currentVersion + 1,
						monthlyLimitMicroUsd: input.monthlyLimitMicroUsd,
						mode: input.mode,
						warningThresholdBasisPoints: input.warningThresholdBasisPoints,
						updatedBy: userId,
						updatedAt,
					});
				budget.resourceVersion = currentVersion + 1;
				budget.monthlyLimitMicroUsd = input.monthlyLimitMicroUsd;
				budget.mode = input.mode;
				budget.warningThresholdBasisPoints = input.warningThresholdBasisPoints;
				budget.updatedBy = userId;
				budget.updatedAt = updatedAt;
				manager.persist(budget);
				recordBillingBudgetVersion(manager, budget);
				return toBillingBudgetDto(budget);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}
}

function assertPositive(value: string, label: string): void {
	if (!MicroUsd.parse(value).isPositive())
		throw new ConflictException(
			apiError(
				BillingErrorCode.AMOUNT_NOT_POSITIVE,
				`${label} must be greater than zero. Enter a positive amount.`
			)
		);
}
