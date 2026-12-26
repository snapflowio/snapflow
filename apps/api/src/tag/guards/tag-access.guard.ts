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
import { TagNotFoundException } from '../exceptions/tag-not-found.exception';
import { TagService } from '../services/tag.service';

@Injectable()
export class TagAccessGuard extends ResourceAccessGuard {
	constructor(private readonly tags: TagService) {
		super();
	}

	protected organizationIdOf(request: ResourceRequest): Promise<string> {
		return this.tags.getOrganizationId(request.params.tagId);
	}

	protected notFound(): TagNotFoundException {
		return new TagNotFoundException();
	}
}
