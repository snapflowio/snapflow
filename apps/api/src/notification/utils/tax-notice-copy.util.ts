/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MicroUsd } from '../../common/values/micro-usd.value';
import { TaxFormNoticeReason } from '../../tax/enums/tax-form-notice-reason.enum';
import {
	DASHBOARD_NOTICE_PATH,
	type HostNoticeKind,
} from '../constants/notice.constants';
import type { HostNotice } from '../events/host-notice.event';
import type { NoticeAction, NoticeCopy } from '../types/notice.types';

type TaxNotice = Extract<
	HostNotice,
	{
		kind:
			| typeof HostNoticeKind.PAYOUTS_HELD_TAX_FORM
			| typeof HostNoticeKind.TAX_RECIPIENT_COPY_AVAILABLE;
	}
>;

type TaxFormNotice = Extract<TaxNotice, { reason: TaxFormNoticeReason }>;

const SUBMIT_TAX_FORM: NoticeAction = {
	label: 'Submit tax form',
	path: DASHBOARD_NOTICE_PATH.TAX_FORM,
};

const DOWNLOAD_RECIPIENT_COPY: NoticeAction = {
	label: 'Download Form 1099',
	path: DASHBOARD_NOTICE_PATH.TAX_FORM,
};

const UNTIL_THRESHOLD_NOTE =
	'Earnings keep posting until the yearly threshold.';

function beforeThreshold(thresholdMicroUsd: string | null): string {
	return thresholdMicroUsd === null
		? 'before Snapflow can post more of its earnings this year'
		: `before its earnings pass $${MicroUsd.parse(thresholdMicroUsd).toUsd()} this year`;
}

function taxFormCopy(
	organizationName: string,
	notice: TaxFormNotice
): NoticeCopy {
	const deadline = beforeThreshold(notice.thresholdMicroUsd);
	switch (notice.reason) {
		case TaxFormNoticeReason.REQUESTED:
			return {
				subject: `${organizationName}: tax form needed`,
				heading: 'A tax form is needed',
				paragraphs: [
					`US tax rules need a Form W-9 from ${organizationName}, or a Form W-8 for a host outside the United States, ${deadline}.`,
				],
				note: `It takes about a minute. ${UNTIL_THRESHOLD_NOTE}`,
				action: SUBMIT_TAX_FORM,
			};
		case TaxFormNoticeReason.HELD:
			return {
				subject: `${organizationName}: earnings held for a tax form`,
				heading: 'Earnings are held for a tax form',
				paragraphs: [
					`${organizationName} reached the yearly amount Snapflow can pay without a valid tax form on file.`,
					'Its machines keep earning, but new earnings are not posted for withdrawal until a form is submitted.',
				],
				note: 'Everything held so far is posted on the next run after the form is submitted.',
				action: SUBMIT_TAX_FORM,
			};
		case TaxFormNoticeReason.EXPIRED:
			return {
				subject: `${organizationName}: tax form expired`,
				heading: 'The Form W-8 on file expired',
				paragraphs: [
					'A Form W-8 is valid until the end of the third calendar year after it was signed.',
					`Submit a new form ${deadline}.`,
				],
				note: UNTIL_THRESHOLD_NOTE,
				action: SUBMIT_TAX_FORM,
			};
		case TaxFormNoticeReason.INVALID:
			return {
				subject: `${organizationName}: tax form rejected`,
				heading: 'The tax form on file was rejected',
				paragraphs: [
					`Snapflow could not accept the tax form of ${organizationName}, for example because the IRS reported that its name and identification number do not match.`,
					`Submit a corrected form ${deadline}.`,
				],
				note: UNTIL_THRESHOLD_NOTE,
				action: SUBMIT_TAX_FORM,
			};
	}
}

export function taxNoticeCopy(
	organizationName: string,
	notice: TaxNotice
): NoticeCopy {
	if ('reason' in notice) return taxFormCopy(organizationName, notice);
	return {
		subject: `${organizationName}: ${notice.year} Form 1099 available`,
		heading: `Your ${notice.year} Form 1099 is ready`,
		paragraphs: [
			`The ${notice.year} Form 1099 for ${organizationName} is ready to download from the dashboard.`,
		],
		note: `It stays available until October 15, ${notice.year + 1}.`,
		action: DOWNLOAD_RECIPIENT_COPY,
	};
}
