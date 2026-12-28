/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Injectable,
	Logger,
	type OnModuleDestroy,
	type OnModuleInit,
} from '@nestjs/common';
import { CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import {
	AUTO_SWEEP,
	AUTO_SWEEP_WAKE,
} from '../../constants/auto-sweep.constants';
import { AutoSweepKeeperService } from '../../services/auto-sweep/auto-sweep-keeper.service';
import { ChainIdentityCheckService } from '../../services/chain/chain-identity-check.service';
import { ChainPaceService } from '../../services/chain/chain-pace.service';

@Injectable()
export class AutoSweepJob implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(AutoSweepJob.name);
	private unsubscribe: (() => void) | null = null;

	constructor(
		private readonly keeper: AutoSweepKeeperService,
		private readonly chainIdentity: ChainIdentityCheckService,
		private readonly pace: ChainPaceService,
		private readonly wakes: ControlWakeService,
		private readonly registry: SchedulerRegistry
	) {}

	onModuleInit(): void {
		this.unsubscribe = this.wakes.subscribe(
			AUTO_SWEEP_WAKE.topic,
			AUTO_SWEEP_WAKE.id,
			() => {
				this.sweepOnWake().catch((error: unknown) => {
					this.logger.error('Auto sweep after a wake failed', error);
				});
			}
		);
	}

	onModuleDestroy(): void {
		this.unsubscribe?.();
	}

	@ScheduledJob(CronExpression.EVERY_10_SECONDS, { name: AUTO_SWEEP.JOB })
	async sweepDue(): Promise<void> {
		if (!this.chainIdentity.verified) return;
		if (!(await this.pace.due(AUTO_SWEEP.JOB))) return;
		await this.keeper.sweepDue();
	}

	private async sweepOnWake(): Promise<void> {
		if (!this.chainIdentity.verified) return;
		if (!this.registry.getCronJob(AUTO_SWEEP.JOB).isActive) return;
		await this.keeper.sweepDue();
	}
}
