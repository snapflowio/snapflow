/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { classifyException } from '../../../common/utils/error/classify-exception.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import type { DeploymentOrigin } from '../../../deployment/services/deployment-queue.service';
import type {
	BulkServiceActionResultDto,
	ServiceActionResultDto,
} from '../../dto/service-bulk.dto';
import { Service } from '../../entities/service.entity';
import { ServiceNotFoundException } from '../../exceptions/service-not-found.exception';
import { ServiceActionService } from './service-action.service';

export interface ServiceSelection {
	organizationId: string;
	environmentId: string;
	serviceIds: readonly string[];
	scopedServiceIds: readonly string[] | null;
}

type ServiceAction = (serviceId: string) => Promise<unknown>;

@Injectable()
export class ServiceBulkActionService {
	private readonly logger = new Logger(ServiceBulkActionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly actions: ServiceActionService
	) {}

	deploy(
		selection: ServiceSelection,
		origin: DeploymentOrigin
	): Promise<BulkServiceActionResultDto> {
		return this.run(selection, (serviceId) =>
			this.actions.enqueue(
				selection.organizationId,
				serviceId,
				DeploymentKind.DEPLOY,
				{},
				origin
			)
		);
	}

	start(selection: ServiceSelection): Promise<BulkServiceActionResultDto> {
		return this.run(selection, (serviceId) =>
			this.actions.start(selection.organizationId, serviceId)
		);
	}

	stop(selection: ServiceSelection): Promise<BulkServiceActionResultDto> {
		return this.run(selection, (serviceId) =>
			this.actions.stop(selection.organizationId, serviceId)
		);
	}

	private async run(
		selection: ServiceSelection,
		action: ServiceAction
	): Promise<BulkServiceActionResultDto> {
		await this.assertSelectable(selection);
		const results: ServiceActionResultDto[] = [];
		for (const serviceId of selection.serviceIds) {
			results.push({ serviceId, error: await this.attempt(serviceId, action) });
		}
		return { results };
	}

	private async attempt(
		serviceId: string,
		action: ServiceAction
	): Promise<ServiceActionResultDto['error']> {
		try {
			await action(serviceId);
			return null;
		} catch (error) {
			const { body, log } = classifyException(error);
			if (log) {
				this.logger.error(
					`Bulk action on service ${serviceId} failed: ${errorMessage(error)}`
				);
			}
			return { code: body.code, message: body.message };
		}
	}

	private async assertSelectable({
		organizationId,
		environmentId,
		serviceIds,
		scopedServiceIds,
	}: ServiceSelection): Promise<void> {
		const found = await this.entityManager.count(Service, {
			id: { $in: [...serviceIds] },
			organizationId,
			environmentId,
		});
		if (
			found !== serviceIds.length ||
			(scopedServiceIds &&
				!serviceIds.every((serviceId) => scopedServiceIds.includes(serviceId)))
		) {
			throw new ServiceNotFoundException();
		}
	}
}
