/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import type { Service } from '../entities/service.entity';

export class ServiceRuntimeStateChangedEvent {
	constructor(
		readonly manager: EntityManager,
		readonly service: Service,
		readonly previousState: ServiceRuntimeState,
		readonly crashReason: string | null
	) {}
}
