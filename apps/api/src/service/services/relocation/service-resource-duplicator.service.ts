/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { Service } from '../../entities/service.entity';
import { ServiceBasicAuth } from '../../entities/service-basic-auth.entity';
import { ServiceRedirect } from '../../entities/service-redirect.entity';
import { ServiceTag } from '../../entities/service-tag.entity';
import type { TextRenaming } from '../../utils/naming/app-name-renaming.util';
import { ServiceBasicAuthService } from '../configuration/service-basic-auth.service';
import { ServiceMaintenanceService } from '../configuration/service-maintenance.service';
import { ServicePatchService } from '../configuration/service-patch.service';
import { ServicePortService } from '../configuration/service-port.service';
import { ServiceRedirectService } from '../configuration/service-redirect.service';
import { ServiceMountService } from '../data/service-mount.service';

@Injectable()
export class ServiceResourceDuplicator {
	constructor(
		private readonly mounts: ServiceMountService,
		private readonly patches: ServicePatchService,
		private readonly ports: ServicePortService,
		private readonly redirects: ServiceRedirectService,
		private readonly basicAuth: ServiceBasicAuthService,
		private readonly maintenance: ServiceMaintenanceService
	) {}

	async duplicate(
		manager: EntityManager,
		source: Service,
		copy: Service,
		rename: TextRenaming
	): Promise<void> {
		const owner = [manager, source.organizationId, source.id] as const;
		if (source.kind !== ServiceKind.DATABASE) {
			await this.ports.copy(manager, source, copy);
		}
		await this.mounts.copy(manager, source, copy, rename);
		await this.patches.copy(manager, source, copy, rename);
		await this.maintenance.copy(manager, source, copy);
		for (const redirect of await this.redirects.list(...owner)) {
			manager.create(ServiceRedirect, {
				...ownedBy(copy),
				regex: redirect.regex,
				replacement: rename(redirect.replacement),
				permanent: redirect.permanent,
				createdAt: redirect.createdAt,
			});
		}
		for (const { tagId } of await manager.find(ServiceTag, {
			serviceId: source.id,
		})) {
			manager.create(ServiceTag, {
				id: randomUUID(),
				serviceId: copy.id,
				tagId,
			});
		}
		for (const credential of await this.basicAuth.list(...owner)) {
			manager.create(ServiceBasicAuth, {
				...ownedBy(copy),
				username: credential.username,
				passwordHash: credential.passwordHash,
				createdAt: credential.createdAt,
			});
		}
	}
}

function ownedBy({ organizationId, id: serviceId }: Service) {
	return { id: randomUUID(), organizationId, serviceId };
}
