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
import { MEMBER_WALLET_REVOCATION_JOB } from '../../constants/team-wallet.constants';
import { MemberWalletRevocationService } from '../../services/wallets/member-wallet-revocation.service';

@Injectable()
export class MemberWalletRevocationJob {
	constructor(private readonly wallets: MemberWalletRevocationService) {}

	@ScheduledJob(CronExpression.EVERY_10_MINUTES, {
		name: MEMBER_WALLET_REVOCATION_JOB,
	})
	revokeFormerMembers(): Promise<void> {
		return this.wallets.revokeFormerMembers();
	}
}
