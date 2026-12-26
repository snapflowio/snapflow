/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { LEGAL_CHANGE_NOTICE } from '../../constants/legal-change-notice.constants';
import { LegalChangeNoticeService } from '../../services/legal-change-notice.service';

@Injectable()
export class LegalChangeNoticeJob {
	constructor(private readonly notices: LegalChangeNoticeService) {}

	@ScheduledJob(LEGAL_CHANGE_NOTICE.EXPRESSION, {
		name: LEGAL_CHANGE_NOTICE.JOB,
		exclusive: { leaseSeconds: LEGAL_CHANGE_NOTICE.LOCK_TTL_SECONDS },
	})
	scan(): Promise<void> {
		return this.notices.scan();
	}
}
