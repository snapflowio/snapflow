/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { DomainOwnerKind } from '@snapflow/schemas/domain/enums/domain-owner-kind.enum';
import type { Application } from '../../application/entities/application.entity';
import { SERVICE_ROUTE_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { Domain } from '../../domain/entities/domain.entity';
import { DomainHostService } from '../../domain/services/domain-host.service';
import { domainRoute } from '../../domain/utils/service-route.util';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Exposure } from '../../networking/entities/exposure.entity';
import { EXPOSURE_DESIRED_STATE } from '../../networking/enums/exposure-desired-state.enum';
import { ServiceExposureService } from '../../networking/services/exposure/service-exposure.service';
import { ServiceBasicAuth } from '../../service/entities/service-basic-auth.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { PreviewDeployment } from '../entities/preview-deployment.entity';
import { previewWorkloadOwner } from '../utils/preview-owner.util';

@Injectable()
export class PreviewRoutingService {
	constructor(
		private readonly hosts: DomainHostService,
		private readonly exposures: ServiceExposureService
	) {}

	async createDomain(
		manager: EntityManager,
		preview: PreviewDeployment,
		application: Application
	): Promise<void> {
		manager.create(Domain, {
			id: randomUUID(),
			organizationId: preview.organizationId,
			ownerKind: DomainOwnerKind.PREVIEW,
			previewDeploymentId: preview.id,
			internalPath: APPLICATION_DEFAULTS.PREVIEW_PATH,
			stripPath: false,
			noIndex: true,
			enabled: true,
			...(await this.hosts.fields(
				manager,
				preview,
				this.hosts.generate(preview),
				application.previewHttps,
				await databaseNow(manager)
			)),
			path: application.previewPath,
			port: application.previewPort,
		});
		await manager.flush();
	}

	async applySettings(
		manager: EntityManager,
		{ id }: PreviewDeployment,
		{ previewPath, previewPort, previewHttps }: Application
	): Promise<Domain> {
		const domain = await manager.findOneOrFail(Domain, {
			previewDeploymentId: id,
		});
		manager.assign(domain, {
			path: previewPath,
			port: previewPort,
			https: previewHttps,
		});
		await manager.flush();
		return domain;
	}

	async syncForService(
		manager: EntityManager,
		serviceId: string
	): Promise<void> {
		const previews = await manager.find(
			PreviewDeployment,
			{ serviceId },
			{ orderBy: { id: QueryOrder.ASC } }
		);
		for (const preview of previews) await this.sync(manager, preview);
	}

	async sync(
		manager: EntityManager,
		preview: PreviewDeployment,
		routedIds?: readonly string[]
	): Promise<void> {
		await lockAdvisoryKey(manager, preview.id, SERVICE_ROUTE_LOCK_NAMESPACE);
		const workloads = await manager.find(Workload, {
			...previewWorkloadOwner(preview),
			desiredState: { $ne: WorkloadDesiredState.DESTROYED },
		});
		const workloadIds =
			routedIds ?? (await this.routeHolderIds(manager, preview));
		const domains = await manager.find(Domain, {
			previewDeploymentId: preview.id,
		});
		const basicAuth = (
			await manager.find(
				ServiceBasicAuth,
				{ serviceId: preview.serviceId },
				{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
			)
		).map(({ username, passwordHash }) => ({ username, passwordHash }));
		await this.exposures.reconcile(manager, {
			organizationId: preview.organizationId,
			owner: { previewDeploymentId: preview.id },
			workloads,
			routes: domains.map((domain) =>
				domainRoute(domain, {
					workloadIds,
					podPorts: [],
					redirects: [],
					basicAuth,
				})
			),
		});
	}

	waitRouted(
		workloads: readonly Workload[],
		signal: AbortSignal
	): Promise<boolean> {
		return this.exposures.waitRouted(
			workloads.map(({ id }) => id),
			signal
		);
	}

	waitDrained(
		workloads: readonly Workload[],
		signal: AbortSignal
	): Promise<boolean> {
		return this.exposures.waitDrained(
			workloads.map(({ id }) => id),
			signal
		);
	}

	private async routeHolderIds(
		manager: EntityManager,
		{ id }: PreviewDeployment
	): Promise<string[]> {
		const holders = await manager.find(
			Exposure,
			{
				previewDeploymentId: id,
				domainId: { $ne: null },
				desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
			},
			{ fields: ['workloadId'], disableIdentityMap: true }
		);
		return holders.map(({ workloadId }) => workloadId);
	}
}
