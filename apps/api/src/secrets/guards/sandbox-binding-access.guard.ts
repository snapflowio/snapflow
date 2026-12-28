/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { ResourceRequest } from '../../common/guards/resource-access.guard';
import { ProjectScopedAccessGuard } from '../../organization/guards/project-scoped-access.guard';
import { sandboxLocation } from '../../organization/queries/project-location.query';
import type { ScopedProjectLocation } from '../../organization/utils/project-scope.util';
import { SandboxNotFoundException } from '../../sandbox/exceptions/sandbox-not-found.exception';

@Injectable()
export class SandboxBindingAccessGuard extends ProjectScopedAccessGuard {
	protected locate({
		params: { sandboxId },
	}: ResourceRequest): Promise<ScopedProjectLocation | null> {
		return sandboxLocation(this.entityManager, sandboxId);
	}

	protected notFound({
		params: { sandboxId },
	}: ResourceRequest): SandboxNotFoundException {
		return new SandboxNotFoundException(sandboxId);
	}
}
