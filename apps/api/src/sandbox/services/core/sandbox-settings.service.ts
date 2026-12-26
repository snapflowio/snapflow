/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable } from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import type { Sandbox } from '../../entities/sandbox.entity';
import { SandboxErrorCode } from '../../enums/sandbox-error-code.enum';
import { autoDeleteIntervalMatchesMode } from '../../utils/runtime/ephemeral.util';
import {
	resolveAutoArchiveInterval,
	resolveAutoStopInterval,
} from '../../utils/runtime/sandbox-interval.util';
import { requireCustomerLabels } from '../../utils/sandbox-labels.util';
import { SandboxService } from './sandbox.service';

type SandboxSettings = Partial<
	Pick<
		Sandbox,
		'labels' | 'autoStopInterval' | 'autoArchiveInterval' | 'autoDeleteInterval'
	>
>;

@Injectable()
export class SandboxSettingsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxService: SandboxService
	) {}

	replaceLabels(
		sandboxIdOrName: string,
		labels: Sandbox['labels'],
		organizationId: string
	): Promise<Sandbox> {
		return this.update(sandboxIdOrName, organizationId, () => ({
			labels: requireCustomerLabels(labels),
		}));
	}

	setAutostopInterval(
		sandboxIdOrName: string,
		interval: number,
		organizationId: string
	): Promise<Sandbox> {
		return this.update(sandboxIdOrName, organizationId, () => ({
			autoStopInterval: resolveAutoStopInterval(interval),
		}));
	}

	setAutoArchiveInterval(
		sandboxIdOrName: string,
		interval: number,
		organizationId: string
	): Promise<Sandbox> {
		return this.update(sandboxIdOrName, organizationId, () => ({
			autoArchiveInterval: resolveAutoArchiveInterval(interval),
		}));
	}

	setAutoDeleteInterval(
		sandboxIdOrName: string,
		interval: number,
		organizationId: string
	): Promise<Sandbox> {
		return this.update(sandboxIdOrName, organizationId, (sandbox) => {
			if (!autoDeleteIntervalMatchesMode(sandbox.workload.mode, interval)) {
				throw new BadRequestException(
					apiError(
						SandboxErrorCode.INTERVAL_INVALID,
						'This interval would change whether the sandbox is deleted when it stops. Keep the current mode.'
					)
				);
			}
			return { autoDeleteInterval: interval };
		});
	}

	private async update(
		sandboxIdOrName: string,
		organizationId: string,
		changeFor: (sandbox: Sandbox) => SandboxSettings
	): Promise<Sandbox> {
		const sandbox = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		Object.assign(sandbox, changeFor(sandbox));
		await this.entityManager.flush();
		return sandbox;
	}
}
