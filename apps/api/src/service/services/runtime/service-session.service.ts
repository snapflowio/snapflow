/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { OrganizationAuthContext } from '../../../common/types/organization-auth-context.types';
import type { ProtectedAccessGrantDto } from '../../../networking/dto/protected-access.dto';
import type { SystemExposureService } from '../../../networking/enums/system-exposure-service.enum';
import { ProtectedAccessGrantService } from '../../../networking/services/protected-access/protected-access-grant.service';
import { SystemExposureLeaseService } from '../../../networking/services/system-exposure/system-exposure-lease.service';
import { SERVICE_ACCESS_SESSION_SECONDS } from '../../constants/service.constants';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import { ServiceContainerService } from './service-container.service';

@Injectable()
export class ServiceSessionService {
	constructor(
		private readonly containers: ServiceContainerService,
		private readonly systemExposures: SystemExposureLeaseService,
		private readonly accessGrants: ProtectedAccessGrantService
	) {}

	async open(
		authContext: OrganizationAuthContext,
		serviceId: string,
		systemService: SystemExposureService,
		workloadId?: string
	): Promise<ProtectedAccessGrantDto> {
		const running = await this.containers.running(serviceId);
		const workload = workloadId
			? running.find(({ id }) => id === workloadId)
			: running[0];
		if (!workload) throw SERVICE_ERRORS.replicaNotRunning();
		const exposure = await this.systemExposures.request(
			authContext.organizationId,
			workload.id,
			systemService,
			SERVICE_ACCESS_SESSION_SECONDS
		);
		return this.accessGrants.issueWhenActive(
			authContext,
			workload.id,
			exposure.id,
			{ sessionLifetimeSeconds: SERVICE_ACCESS_SESSION_SECONDS }
		);
	}
}
