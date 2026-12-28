/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AbuseReportCategory } from '@snapflow/schemas/abuse/enums/abuse-report-category.enum';
import type { AbuseResource } from '../../abuse/dto/abuse-appeal.dto';
import type { AbuseSignalKind } from '../../abuse/enums/abuse-signal-kind.enum';
import type {
	AbuseNoticeAudience,
	AbuseNoticeKind,
} from '../constants/notice.constants';

export interface AbuseNotice {
	kind: AbuseNoticeKind;
	caseId: string;
	category: AbuseReportCategory | null;
	audience: AbuseNoticeAudience;
	resource: AbuseResource;
	machineId: string | null;
	machineName: string | null;
	signals: AbuseSignalKind[];
	automated: boolean;
}

export class AbuseNoticeEvent {
	constructor(
		readonly organizationId: string,
		readonly noticeId: string,
		readonly notice: AbuseNotice,
		readonly observedAt: Date
	) {}
}
