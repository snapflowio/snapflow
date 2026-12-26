/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { BUILD_PROVENANCE } from '../../../config/constants/build-provenance.constants';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { VolumeUsagePeriod } from '../../../usage/entities/volume-usage-period.entity';
import type { WorkloadBillableUsage } from '../../../usage/entities/workload-billable-usage.entity';
import type { WorkloadUsagePeriod } from '../../../usage/entities/workload-usage-period.entity';
import {
	allocationColumns,
	quantityColumns,
} from '../../../usage/utils/usage-quantities.util';
import {
	BillingBeneficiaryKind,
	BillingEvidenceStatus,
	BillingLineSourceType,
	SANDBOX_RESOURCE_SKU,
	VOLUME_RESOURCE_SKU,
} from '../../constants/billing.constants';
import { BillingLineItem } from '../../entities/billing-line-item.entity';
import { lineConsumptionTax } from '../../utils/billing-profile/line-consumption-tax.util';
import {
	type BillingLineContentSource,
	billingLineContentDigest,
} from '../../utils/line-item/billing-line-content.util';
import type { VolumeUsageCharge } from '../../utils/volume-usage-charge.util';

@Injectable()
export class BillingLineItemService {
	async findRequired(
		manager: EntityManager,
		sourceType: BillingLineSourceType,
		sourceId: string,
		lockMode?: LockMode
	): Promise<BillingLineItem> {
		const line = await manager.findOne(
			BillingLineItem,
			{ sourceType, sourceId },
			{ lockMode }
		);
		if (!line) {
			throw new Error(`Billing line for ${sourceType}:${sourceId} is missing`);
		}
		return line;
	}

	async projectCompute(
		manager: EntityManager,
		period: WorkloadUsagePeriod,
		billable: WorkloadBillableUsage
	): Promise<BillingLineItem> {
		return this.createIdempotently(manager, {
			sourceType: BillingLineSourceType.WORKLOAD_USAGE_PERIOD,
			sourceId: period.id,
			customerOrganizationId: billable.customerOrganizationId,
			beneficiaryKind: BillingBeneficiaryKind.HOST_ORGANIZATION,
			beneficiaryReference: billable.hostOrganizationId,
			hostOrganizationId: billable.hostOrganizationId,
			workloadId: billable.workloadId,
			placementId: billable.placementId,
			machineId: billable.machineId,
			assignmentGeneration: billable.assignmentGeneration,
			resourceSku: SANDBOX_RESOURCE_SKU,
			periodStart: billable.startAt,
			periodEnd: billable.endAt,
			consumedQuantities: {
				durationMillis: billable.durationMillis,
				cpu: billable.cpu,
				memoryGiB: billable.memoryGiB,
				diskGiB: billable.diskGiB,
				gpu: billable.gpu,
			},
			placementPriceId: billable.placementPriceId,
			quantities: {
				vcpuMillis: billable.vcpuMillis,
				memoryGibMillis: billable.memoryGibMillis,
				gpuMillis: billable.gpuMillis,
				runningDiskGibMillis: billable.runningDiskGibMillis,
				stoppedDiskGibMillis: billable.stoppedDiskGibMillis,
				runningMillis: billable.runningMillis,
			},
			amountMicroUsd: billable.priceMicroUsd,
			supplyCostMicroUsd: billable.supplyCostMicroUsd,
		});
	}

	async projectVolume(
		manager: EntityManager,
		period: VolumeUsagePeriod & { endAt: Date },
		{ durationMillis, allocation, quantities, price }: VolumeUsageCharge
	): Promise<BillingLineItem> {
		return this.createIdempotently(manager, {
			sourceType: BillingLineSourceType.VOLUME_USAGE_PERIOD,
			sourceId: period.id,
			customerOrganizationId: period.customerOrganizationId,
			beneficiaryKind: BillingBeneficiaryKind.HOST_ORGANIZATION,
			beneficiaryReference: period.hostOrganizationId,
			hostOrganizationId: period.hostOrganizationId,
			workloadId: null,
			placementId: null,
			machineId: period.machineId,
			assignmentGeneration: null,
			resourceSku: VOLUME_RESOURCE_SKU,
			periodStart: period.startAt,
			periodEnd: period.endAt,
			consumedQuantities: {
				durationMillis: durationMillis.toString(),
				diskGiB: allocationColumns(allocation).diskGiB,
			},
			placementPriceId: null,
			quantities: quantityColumns(quantities),
			amountMicroUsd: price.priceMicroUsd.toString(),
			supplyCostMicroUsd: price.supplyCostMicroUsd.toString(),
		});
	}

	private async createIdempotently(
		manager: EntityManager,
		content: BillingLineContentSource
	): Promise<BillingLineItem> {
		const contentDigest = billingLineContentDigest(content);
		const existing = await manager.findOne(BillingLineItem, {
			sourceType: content.sourceType,
			sourceId: content.sourceId,
		});
		if (existing) {
			if (
				existing.contentDigest !== contentDigest ||
				billingLineContentDigest(existing) !== contentDigest
			) {
				throw new Error(
					`Billing source ${content.sourceType}:${content.sourceId} was replayed with different content`
				);
			}
			return existing;
		}
		const line = manager.create(BillingLineItem, {
			...content,
			...(await lineConsumptionTax(
				manager,
				content.customerOrganizationId,
				content.periodEnd
			)),
			id: randomUUID(),
			contentDigest,
			computedRevision: BUILD_PROVENANCE.sourceRevision,
			evidenceStatus: BillingEvidenceStatus.PENDING,
			reconciliationReason: null,
			reconciledAt: null,
			createdAt: await databaseNow(manager),
		});
		manager.persist(line);
		return line;
	}
}
