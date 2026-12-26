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
import { errorMessage } from '../../common/utils/error/error.util';
import { keysetRows } from '../../common/utils/pagination/keyset-pages.util';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { SUSPENDED_SERVICE_RESTORE } from '../constants/organization-suspension.constants';
import { SuspensionStoppedService } from '../entities/suspension-stopped-service.entity';
import {
	forgetStoppedServicesOfDeletedOrganizations,
	restorableStoppedServices,
	type StoppedService,
} from '../queries/suspension-stopped-service.query';

@Injectable()
export class SuspendedServiceRestoreService {
	private readonly logger = new Logger(SuspendedServiceRestoreService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceActionService
	) {}

	async restoreLifted(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			await forgetStoppedServicesOfDeletedOrganizations(this.entityManager);
			for await (const stopped of keysetRows({
				limit: SUSPENDED_SERVICE_RESTORE.BATCH_SIZE,
				load: (after: string | null, limit) =>
					restorableStoppedServices(this.entityManager, after, limit),
				keyOf: ({ id }) => id,
			})) {
				await this.restore(stopped);
			}
		});
	}

	private async restore(stopped: StoppedService): Promise<void> {
		const { organizationId, serviceId } = stopped;
		try {
			if (await this.isStopped(stopped)) {
				await this.services.start(organizationId, serviceId);
				this.logger.log(
					`Started service ${serviceId} of organization ${organizationId} again: the suspension that stopped it was lifted`
				);
			}
		} catch (error) {
			await this.recordFailure(stopped, error);
			return;
		}
		await this.entityManager.nativeDelete(
			SuspensionStoppedService,
			recordOf(stopped)
		);
	}

	private async isStopped({
		organizationId,
		serviceId,
	}: StoppedService): Promise<boolean> {
		const stopped = await this.entityManager.count(Workload, {
			organizationId,
			ownerKind: WorkloadOwnerKind.SERVICE,
			ownerId: serviceId,
			desiredState: WorkloadDesiredState.STOPPED,
		});
		return stopped > 0;
	}

	private async recordFailure(
		stopped: StoppedService,
		error: unknown
	): Promise<void> {
		const attempts = stopped.restoreAttempts + 1;
		const { organizationId, serviceId } = stopped;
		if (attempts < SUSPENDED_SERVICE_RESTORE.MAX_ATTEMPTS) {
			await this.entityManager.nativeUpdate(
				SuspensionStoppedService,
				recordOf(stopped),
				{ restoreAttempts: attempts }
			);
			this.logger.warn(
				`Service ${serviceId} of organization ${organizationId} did not start again yet after its suspension was lifted: ${errorMessage(error)}`
			);
			return;
		}
		await this.entityManager.nativeDelete(
			SuspensionStoppedService,
			recordOf(stopped)
		);
		this.logger.error(
			`Service ${serviceId} of organization ${organizationId} did not start again after ${attempts} tries since its suspension was lifted; the team can start it by hand: ${errorMessage(error)}`
		);
	}
}

function recordOf({
	id,
	stoppedAt,
}: StoppedService): Pick<SuspensionStoppedService, 'id' | 'stoppedAt'> {
	return { id, stoppedAt };
}
