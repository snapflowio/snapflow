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
import { TEAM_WALLET_CUSTODY_CHECK } from '../../constants/team-wallet.constants';
import { TeamWalletCustodyCheckService } from '../../services/wallets/team-wallet-custody-check.service';

@Injectable()
export class TeamWalletCustodyCheckJob {
	constructor(private readonly custody: TeamWalletCustodyCheckService) {}

	@ScheduledJob(CronExpression.EVERY_DAY_AT_4AM, {
		name: TEAM_WALLET_CUSTODY_CHECK.JOB,
	})
	checkAll(): Promise<void> {
		return this.custody.checkAll();
	}
}
