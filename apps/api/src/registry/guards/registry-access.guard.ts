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
import { RegistryType } from '../enums/registry-type.enum';
import { RegistryNotFoundException } from '../exceptions/registry-not-found.exception';
import { RegistryService } from '../services/registry.service';

@Injectable()
export class RegistryAccessGuard extends ResourceAccessGuard {
	constructor(private readonly registries: RegistryService) {
		super();
	}

	protected async organizationIdOf(
		request: ResourceRequest
	): Promise<string | null> {
		const registry = await this.registries.findOneOrFail(request.params.id);
		return registry.registryType === RegistryType.CLOUD
			? registry.organizationId
			: null;
	}

	protected notFound(request: ResourceRequest): RegistryNotFoundException {
		return new RegistryNotFoundException(request.params.id);
	}
}
