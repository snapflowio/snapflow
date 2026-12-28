/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { SortDirection } from '@snapflow/schemas/common/enums/sort-direction.enum';
import { apiError } from '../../../common/utils/error/api-error.util';
import { findCursorPage } from '../../../common/utils/pagination/cursor-page.util';
import { toIsoStringOrUndefined } from '../../../common/utils/time.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import { WorkloadNotFoundException } from '../../../workload/exceptions/workload-not-found.exception';
import { SandboxBillingState } from '../../constants/billing.constants';
import type {
	BillingLineItemDto,
	BillingLineItemPageDto,
	ExportBillingQueryDto,
	ListBillingUsageQueryDto,
} from '../../dto/billing-line-item.dto';
import type {
	BillingProjectUsageQueryDto,
	BillingProjectUsageReportDto,
} from '../../dto/billing-project-usage.dto';
import type { BillingResourceDto } from '../../dto/billing-resource.dto';
import type {
	BillingSandboxUsageDto,
	BillingSandboxUsagePageDto,
	ListBillingSandboxUsageQueryDto,
	SandboxBillingSummaryDto,
} from '../../dto/billing-sandbox-usage.dto';
import { BillingLineAdjustment } from '../../entities/billing-line-adjustment.entity';
import { BillingLineItem } from '../../entities/billing-line-item.entity';
import { PlacementBillingAuthorization } from '../../entities/placement-billing-authorization.entity';
import { BillingErrorCode } from '../../enums/billing-error-code.enum';
import { lineResources } from '../../queries/billing-resource.query';
import { liveAccrualByPlacement } from '../../queries/live-accrual.query';
import { projectUsageRows } from '../../queries/project-usage.query';
import {
	SandboxUsageSort,
	sandboxUsageRows,
	sandboxUsageTotal,
} from '../../queries/sandbox-usage.query';
import { billingLineAmounts } from '../../utils/line-item/billing-line-amount.util';
import { billingLineCategory } from '../../utils/line-item/billing-line-category.util';
import { projectUsageReport } from '../../utils/reporting/billing-project-usage.util';
import {
	decodeSandboxUsageCursor,
	sandboxUsagePage,
	toSandboxUsageDto,
} from '../../utils/reporting/billing-sandbox-usage.util';

const BILLING_EXPORT_PAGE_LINES = 1_000;
const SINGLE_SANDBOX_LIMIT = 1;
const NEWEST_LINES_FIRST = {
	periodEnd: QueryOrder.DESC,
	id: QueryOrder.DESC,
} as const;

@Injectable()
export class BillingLineQueryService {
	constructor(private readonly entityManager: EntityManager) {}

	async usage(
		organizationId: string,
		input: ListBillingUsageQueryDto
	): Promise<BillingLineItemPageDto> {
		const page = await findCursorPage(this.entityManager, BillingLineItem, {
			where: {
				customerOrganizationId: organizationId,
				...(input.sandboxId ? { workloadId: input.sandboxId } : {}),
				...serviceWindow(input),
			},
			orderBy: NEWEST_LINES_FIRST,
			limit: input.limit,
			cursor: input.cursor,
		});
		return { ...page, items: await this.toLineDtos(page.items) };
	}

	async projectUsage(
		organizationId: string,
		{ from, to }: BillingProjectUsageQueryDto
	): Promise<BillingProjectUsageReportDto> {
		return projectUsageReport(
			await projectUsageRows(this.entityManager, { organizationId, from, to })
		);
	}

	async sandboxUsage(
		organizationId: string,
		input: ListBillingSandboxUsageQueryDto
	): Promise<BillingSandboxUsagePageDto> {
		const filter = {
			organizationId,
			search: input.search?.trim() || undefined,
			from: input.from,
			to: input.to,
		};
		const [rows, totalMicroUsd] = await Promise.all([
			sandboxUsageRows(this.entityManager, {
				...filter,
				limit: input.limit + 1,
				sort: input.sort,
				direction: input.direction,
				after: input.cursor
					? decodeSandboxUsageCursor(input.cursor, input.sort)
					: undefined,
			}),
			sandboxUsageTotal(this.entityManager, filter),
		]);
		return {
			...sandboxUsagePage(rows, input.limit, input.sort),
			totalMicroUsd,
		};
	}

	async sandboxUsageSummary(
		organizationId: string,
		sandboxId: string
	): Promise<BillingSandboxUsageDto> {
		const [row] = await sandboxUsageRows(this.entityManager, {
			organizationId,
			sandboxId,
			limit: SINGLE_SANDBOX_LIMIT,
			sort: SandboxUsageSort.LAST_ACTIVITY,
			direction: SortDirection.DESC,
		});
		if (!row) {
			throw new NotFoundException(
				apiError(
					BillingErrorCode.USAGE_NOT_FOUND,
					'This sandbox has no billed usage yet. Check again after it has run.'
				)
			);
		}
		return toSandboxUsageDto(row);
	}

	async line(
		organizationId: string,
		lineItemId: string
	): Promise<BillingLineItemDto> {
		const line = await this.entityManager.findOne(BillingLineItem, {
			id: lineItemId,
			customerOrganizationId: organizationId,
		});
		if (!line)
			throw new NotFoundException(
				apiError(
					BillingErrorCode.LINE_ITEM_NOT_FOUND,
					'The billing line was not found. Check the line ID and try again.'
				)
			);
		const [dto] = await this.toLineDtos([line]);
		return dto;
	}

	async sandboxSummary(
		organizationId: string,
		sandboxId: string
	): Promise<SandboxBillingSummaryDto> {
		const sandbox = await this.entityManager.findOne(Workload, {
			id: sandboxId,
			organizationId,
		});
		if (!sandbox) throw new WorkloadNotFoundException(sandboxId);
		const placement = await this.entityManager.findOne(WorkloadPlacement, {
			workloadId: sandbox.id,
			releasedAt: null,
		});
		if (!placement) return { state: SandboxBillingState.PENDING };
		const authorization = await this.entityManager.findOne(
			PlacementBillingAuthorization,
			{ placementId: placement.id }
		);
		if (!authorization) return { state: SandboxBillingState.PENDING };
		const liveAccrual = MicroUsd.sum(
			(
				await liveAccrualByPlacement(
					this.entityManager,
					{ placementId: placement.id, endAt: null },
					await databaseNow(this.entityManager)
				)
			).values()
		);
		return {
			state: SandboxBillingState.ACTIVE,
			placementId: placement.id,
			assignmentGeneration: placement.assignmentGeneration,
			estimatedHourlyMicroUsd: authorization.estimatedHourlyMicroUsd,
			liveAccrualMicroUsd: liveAccrual.toString(),
		};
	}

	async billingAccountName(organizationId: string): Promise<string> {
		const { name } = await this.entityManager
			.fork()
			.findOneOrFail(
				Organization,
				{ id: organizationId },
				{ fields: ['name'] }
			);
		return name;
	}

	async *exportUsage(
		organizationId: string,
		input: ExportBillingQueryDto
	): AsyncGenerator<BillingLineItemDto[]> {
		let cursor: string | undefined;
		do {
			const page = await findCursorPage(this.entityManager, BillingLineItem, {
				where: {
					customerOrganizationId: organizationId,
					...serviceWindow(input),
				},
				orderBy: NEWEST_LINES_FIRST,
				limit: BILLING_EXPORT_PAGE_LINES,
				cursor,
				disableIdentityMap: true,
			});
			yield await this.toLineDtos(page.items);
			cursor = page.nextCursor ?? undefined;
		} while (cursor);
	}

	private async toLineDtos(
		lines: readonly BillingLineItem[]
	): Promise<BillingLineItemDto[]> {
		const [adjustments, resources] = await Promise.all([
			this.adjustmentsFor(lines),
			lineResources(
				this.entityManager,
				lines.map(({ sourceId }) => sourceId)
			),
		]);
		return lines.map((line) => {
			const resource = resources.get(line.sourceId);
			if (!resource) {
				throw new Error(`Billing line ${line.id} has no usage record`);
			}
			return toLineDto(line, resource, adjustments.get(line.id) ?? []);
		});
	}

	private async adjustmentsFor(
		lines: readonly BillingLineItem[]
	): Promise<Map<string, BillingLineAdjustment[]>> {
		if (lines.length === 0) return new Map();
		const adjustments = await this.entityManager.find(
			BillingLineAdjustment,
			{ lineItemId: { $in: lines.map(({ id }) => id) } },
			{ disableIdentityMap: true }
		);
		const byLine = new Map<string, BillingLineAdjustment[]>();
		for (const adjustment of adjustments) {
			const entries = byLine.get(adjustment.lineItemId) ?? [];
			entries.push(adjustment);
			byLine.set(adjustment.lineItemId, entries);
		}
		return byLine;
	}
}

function serviceWindow(input: Pick<ExportBillingQueryDto, 'from' | 'to'>): {
	periodEnd?: { $gte?: Date; $lt?: Date };
} {
	if (!input.from && !input.to) return {};
	return {
		periodEnd: {
			...(input.from ? { $gte: input.from } : {}),
			...(input.to ? { $lt: input.to } : {}),
		},
	};
}

function toLineDto(
	line: BillingLineItem,
	resource: BillingResourceDto,
	adjustments: readonly BillingLineAdjustment[]
): BillingLineItemDto {
	const amounts = billingLineAmounts(line, adjustments);
	return {
		id: line.id,
		customerOrganizationId: line.customerOrganizationId,
		resource,
		placementId: line.placementId,
		machineId: line.machineId,
		hostOrganizationId: line.hostOrganizationId ?? undefined,
		resourceSku: line.resourceSku,
		category: billingLineCategory(line),
		periodStart: line.periodStart.toISOString(),
		periodEnd: line.periodEnd.toISOString(),
		amountMicroUsd: line.amountMicroUsd,
		adjustmentMicroUsd: amounts.adjustmentMicroUsd,
		effectiveMicroUsd: amounts.effectiveMicroUsd,
		consumedQuantities: line.consumedQuantities,
		placementPriceId: line.placementPriceId ?? undefined,
		quantities: line.quantities ?? undefined,
		evidenceStatus: line.evidenceStatus,
		contentDigest: line.contentDigest,
		reconciliationReason: line.reconciliationReason ?? undefined,
		reconciledAt: toIsoStringOrUndefined(line.reconciledAt),
		sourceType: line.sourceType,
		sourceId: line.sourceId,
	};
}
