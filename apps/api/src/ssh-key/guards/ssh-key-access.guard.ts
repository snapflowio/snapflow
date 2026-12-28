/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type NotFoundException } from '@nestjs/common';
import {
	ResourceAccessGuard,
	type ResourceRequest,
} from '../../common/guards/resource-access.guard';
import { isValidUuid } from '../../common/utils/uuid.util';
import { SshKey } from '../entities/ssh-key.entity';
import { SSH_KEY_ERRORS } from '../exceptions/ssh-key.exception';

@Injectable()
export class SshKeyAccessGuard extends ResourceAccessGuard {
	constructor(private readonly entityManager: EntityManager) {
		super();
	}

	protected async organizationIdOf({
		params: { sshKeyId },
	}: ResourceRequest): Promise<string | null> {
		if (!isValidUuid(sshKeyId)) return null;
		const key = await this.entityManager.findOne(
			SshKey,
			{ id: sshKeyId },
			{ fields: ['organizationId'], disableIdentityMap: true }
		);
		return key?.organizationId ?? null;
	}

	protected notFound(): NotFoundException {
		return SSH_KEY_ERRORS.notFound();
	}
}
