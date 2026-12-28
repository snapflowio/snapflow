/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { HostNoticeKind } from '../../notification/constants/notice.constants';
import { HostNoticeEvent } from '../../notification/events/host-notice.event';
import {
	enqueueHostNotice,
	noticeKey,
} from '../../notification/utils/notice-outbox.util';
import { TAX_REPORTING_THRESHOLD_MICRO_USD } from '../constants/tax.constants';
import type { TaxFormNoticeReason } from '../enums/tax-form-notice-reason.enum';

const TAX_NOTICE_KEY = 'tax.notice';

export function enqueueTaxFormNotice(
	manager: EntityManager,
	organizationId: string,
	reason: TaxFormNoticeReason,
	year: number,
	now: Date,
	formId?: string
): Promise<void> {
	return enqueueHostNotice(
		manager,
		new HostNoticeEvent(
			organizationId,
			noticeKey(
				TAX_NOTICE_KEY,
				reason,
				organizationId,
				year,
				...(formId === undefined ? [] : [formId])
			),
			{
				kind: HostNoticeKind.PAYOUTS_HELD_TAX_FORM,
				reason,
				thresholdMicroUsd: TAX_REPORTING_THRESHOLD_MICRO_USD.toString(),
			},
			now
		)
	);
}

export function enqueueRecipientCopyNotice(
	manager: EntityManager,
	organizationId: string,
	year: number,
	now: Date,
	correctsFilingId?: string
): Promise<void> {
	return enqueueHostNotice(
		manager,
		new HostNoticeEvent(
			organizationId,
			noticeKey(
				TAX_NOTICE_KEY,
				HostNoticeKind.TAX_RECIPIENT_COPY_AVAILABLE,
				organizationId,
				year,
				...(correctsFilingId === undefined ? [] : [correctsFilingId])
			),
			{ kind: HostNoticeKind.TAX_RECIPIENT_COPY_AVAILABLE, year },
			now
		)
	);
}
