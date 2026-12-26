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
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type ProjectLocation,
	scopeAllows,
} from '../../organization/utils/project-scope.util';
import { assertVolumesOnMachines } from '../utils/volume-home.util';
import {
	type VolumeFilter,
	visibleVolumeFilter,
} from '../utils/volume-scope.util';
import { VolumeService } from './volume.service';

@Injectable()
export class VolumeAccessService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly memberAccess: MemberAccessService,
		private readonly volumes: VolumeService
	) {}

	async visible(context: OrganizationAuthContext): Promise<VolumeFilter> {
		return visibleVolumeFilter(await this.memberAccess.scopeOf(context));
	}

	async reaches(
		context: OrganizationAuthContext,
		volume: ProjectLocation
	): Promise<boolean> {
		return (
			volume.projectId === null ||
			scopeAllows(await this.memberAccess.scopeOf(context), volume)
		);
	}

	async assertMountable(
		context: OrganizationAuthContext,
		volumeReferences: string[]
	): Promise<void> {
		if (volumeReferences.length === 0) return;
		const volumes = await this.volumes.getVolumesByIdOrName(
			context.organizationId,
			volumeReferences,
			await this.visible(context)
		);
		await assertVolumesOnMachines(this.entityManager, [...volumes.values()]);
	}
}
