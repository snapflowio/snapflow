/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { SETTLEMENT_INDEXER } from '../../constants/escrow.constants';
import { ChainIdentityCheckService } from '../../services/chain/chain-identity-check.service';
import { ChainPaceService } from '../../services/chain/chain-pace.service';
import { SettlementIndexerService } from '../../services/events/settlement-indexer.service';

@Injectable()
export class SettlementIndexerJob {
	constructor(
		private readonly indexer: SettlementIndexerService,
		private readonly chainIdentity: ChainIdentityCheckService,
		private readonly pace: ChainPaceService
	) {}

	@ScheduledJob(CronExpression.EVERY_5_SECONDS, {
		name: SETTLEMENT_INDEXER.JOB,
	})
	async indexConfirmedEvents(): Promise<void> {
		if (!this.chainIdentity.verified) return;
		if (!(await this.pace.due(SETTLEMENT_INDEXER.JOB))) return;
		await this.indexer.indexConfirmedEvents();
	}
}
