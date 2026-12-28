/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { Service } from '../../service/entities/service.entity';
import type { GitSourcedService } from '../entities/git-sourced-service.entity';

type GitSourcedReader = (
	manager: EntityManager,
	serviceId: string
) => Promise<GitSourcedService | null>;

@Injectable()
export class GitSourceRegistry {
	private readonly readers = new Map<ServiceKind, GitSourcedReader>();

	register(kind: ServiceKind, reader: GitSourcedReader): void {
		this.readers.set(kind, reader);
	}

	find(
		manager: EntityManager,
		{ id, kind }: Pick<Service, 'id' | 'kind'>
	): Promise<GitSourcedService | null> {
		const reader = this.readers.get(kind);
		return reader ? reader(manager, id) : Promise.resolve(null);
	}
}
