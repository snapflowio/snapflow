/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import {
	ResourceAccessGuard,
	type ResourceRequest,
} from '../../common/guards/resource-access.guard';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { VolumeNotFoundException } from '../exceptions/volume-not-found.exception';
import { VolumeService } from '../services/volume.service';
import { VolumeAccessService } from '../services/volume-access.service';

@Injectable()
export class VolumeAccessGuard extends ResourceAccessGuard {
	constructor(
		private readonly volumes: VolumeService,
		private readonly volumeAccess: VolumeAccessService
	) {
		super();
	}

	protected async organizationIdOf(
		request: ResourceRequest,
		authContext: OrganizationAuthContext
	): Promise<string | null> {
		const { volumeId, name } = request.params;
		const { organizationId } = authContext;
		const volume = volumeId
			? await this.volumes.findOne(organizationId, volumeId)
			: await this.volumes.findByName(organizationId, name);
		return (await this.volumeAccess.reaches(authContext, volume))
			? volume.organizationId
			: null;
	}

	protected notFound(request: ResourceRequest): VolumeNotFoundException {
		const { volumeId, name } = request.params;
		return new VolumeNotFoundException(volumeId ?? name);
	}
}
