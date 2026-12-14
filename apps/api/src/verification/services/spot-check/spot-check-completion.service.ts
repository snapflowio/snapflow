/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SandboxLifecycleService } from '../../../sandbox/services/lifecycle/sandbox-lifecycle.service';
import {
	OPEN_SPOT_CHECK_STATES,
	SPOT_CHECK,
} from '../../constants/spot-check.constants';
import { MachineSpotCheck } from '../../entities/machine-spot-check.entity';
import { SpotCheckState } from '../../enums/spot-check-state.enum';
import { orphanedSpotCheckSandboxIds } from '../../queries/verification.query';
import type { SpotCheckOutcome } from '../../utils/spot-check/spot-check-outcome.util';
import { SpotCheckFailureService } from './spot-check-failure.service';

const OPEN_STATES: ReadonlySet<SpotCheckState> = new Set(
	Object.values(OPEN_SPOT_CHECK_STATES)
);

@Injectable()
export class SpotCheckCompletionService {
	private readonly logger = new Logger(SpotCheckCompletionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly failures: SpotCheckFailureService,
		private readonly lifecycle: SandboxLifecycleService
	) {}

	async finish(
		check: MachineSpotCheck,
		outcome: SpotCheckOutcome
	): Promise<void> {
		await this.entityManager.transactional(async (manager) => {
			const current = await manager.findOneOrFail(
				MachineSpotCheck,
				{ id: check.id },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!OPEN_STATES.has(current.state)) return;
			const now = await databaseNow(manager);
			current.state = outcome.state;
			current.completedAt = now;
			current.failureReasons =
				outcome.state === SpotCheckState.PASSED ? [] : [...outcome.reasons];
			current.measurements =
				outcome.state === SpotCheckState.ABORTED ? null : outcome.measurements;
			if (outcome.state === SpotCheckState.FAILED) {
				await this.failures.handle(manager, current, now);
			}
			await manager.flush();
		});
		const organizationId = this.config.get('machines.spotCheckOrganizationId');
		if (!check.sandboxId || !organizationId) return;
		await this.destroySandbox(check.sandboxId, organizationId);
	}

	async destroyOrphanedSandboxes(organizationId: string): Promise<void> {
		const sandboxIds = await orphanedSpotCheckSandboxIds(
			this.entityManager,
			organizationId,
			SPOT_CHECK.BATCH_SIZE
		);
		for (const sandboxId of sandboxIds) {
			await this.destroySandbox(sandboxId, organizationId);
		}
	}

	private async destroySandbox(
		sandboxId: string,
		organizationId: string
	): Promise<void> {
		try {
			await this.lifecycle.destroy(sandboxId, organizationId);
		} catch (error) {
			this.logger.warn(
				`Spot check sandbox ${sandboxId} could not be destroyed yet`,
				error
			);
		}
	}
}
