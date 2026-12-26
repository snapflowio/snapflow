/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { AbuseReportCategory } from '@snapflow/schemas/abuse/enums/abuse-report-category.enum';
import { REPEAT_ABUSE } from '../../abuse/constants/abuse-automation.constants';
import {
	ABUSE_CATEGORY_LABEL,
	ABUSE_SIGNAL_LABEL,
	STATEMENT_OF_REASONS,
} from '../../abuse/constants/abuse-copy.constants';
import { RESTRICTED_REPORT_CATEGORIES } from '../../abuse/constants/abuse-report.constants';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import {
	AbuseNoticeAudience,
	AbuseNoticeKind,
	DASHBOARD_NOTICE_PATH,
} from '../constants/notice.constants';
import type { AbuseNotice } from '../events/abuse-notice.event';
import type { NoticeAction, NoticeCopy } from '../types/notice.types';

const SIGNAL_LIST_SEPARATOR = ', ';

const CUSTOMER_ACTION_SUMMARY = {
	[AbuseNoticeKind.CASE_OPENED]: 'is under review',
	[AbuseNoticeKind.THROTTLED]: 'was slowed down',
	[AbuseNoticeKind.SUSPENDED]: 'was stopped and your organization suspended',
	[AbuseNoticeKind.PREVIEW_DISABLED]: 'has its previews disabled',
	[AbuseNoticeKind.CAPS_TIGHTENED]:
		'has its network bandwidth and new connections tightly limited',
	[AbuseNoticeKind.EGRESS_BLOCKED]: 'has its outbound network blocked',
	[AbuseNoticeKind.PAUSED]: 'was stopped',
	[AbuseNoticeKind.TERMINATED]: 'was deleted',
	[AbuseNoticeKind.RESOLVED]: 'is no longer restricted',
	[AbuseNoticeKind.APPEAL_REJECTED]: 'stays restricted after your appeal',
} as const satisfies Record<AbuseNoticeKind, string>;

const HOST_ACTION_SUMMARY = {
	[AbuseNoticeKind.CASE_OPENED]: 'opened a case to review it',
	[AbuseNoticeKind.THROTTLED]: 'limited its bandwidth and new connections',
	[AbuseNoticeKind.SUSPENDED]: 'stopped it',
	[AbuseNoticeKind.PREVIEW_DISABLED]: 'disabled its public previews',
	[AbuseNoticeKind.CAPS_TIGHTENED]:
		'tightly limited its bandwidth and new connections',
	[AbuseNoticeKind.EGRESS_BLOCKED]: 'blocked all its outbound network traffic',
	[AbuseNoticeKind.PAUSED]: 'stopped it',
	[AbuseNoticeKind.TERMINATED]: 'deleted it',
	[AbuseNoticeKind.RESOLVED]: 'closed the case',
	[AbuseNoticeKind.APPEAL_REJECTED]: 'kept its decision after an appeal',
} as const satisfies Record<AbuseNoticeKind, string>;

function signalList(notice: AbuseNotice): string {
	return notice.signals
		.map((signal) => ABUSE_SIGNAL_LABEL[signal])
		.join(SIGNAL_LIST_SEPARATOR);
}

function viewResource({ caseId, resource }: AbuseNotice): NoticeAction {
	return resource.kind === WorkloadOwnerKind.SANDBOX
		? {
				label: 'View sandbox',
				path: `${DASHBOARD_NOTICE_PATH.SANDBOXES}/${encodeURIComponent(resource.id)}`,
			}
		: {
				label: 'View case',
				path: `${DASHBOARD_NOTICE_PATH.ABUSE_APPEALS}/${encodeURIComponent(caseId)}`,
			};
}

function appeal(notice: AbuseNotice): NoticeAction {
	return {
		label:
			notice.category === AbuseReportCategory.COPYRIGHT
				? 'Send a counter-notice'
				: 'Appeal this decision',
		path: `${DASHBOARD_NOTICE_PATH.ABUSE_APPEALS}/${encodeURIComponent(notice.caseId)}`,
	};
}

function viewMachine(notice: AbuseNotice): NoticeAction {
	return notice.machineId
		? {
				label: 'View machine',
				path: `${DASHBOARD_NOTICE_PATH.MACHINES}/${encodeURIComponent(notice.machineId)}`,
			}
		: { label: 'View machines', path: DASHBOARD_NOTICE_PATH.MACHINES };
}

function resolvedCustomerCopy(notice: AbuseNotice): NoticeCopy {
	const summary = `${notice.resource.name} ${CUSTOMER_ACTION_SUMMARY[notice.kind]}`;
	return {
		subject: summary,
		heading: summary,
		paragraphs: [
			`The abuse case on ${notice.resource.name} is closed and the restrictions we placed on it are lifted.`,
		],
		note: `Case ${notice.caseId}.`,
		action: viewResource(notice),
	};
}

function detectorCustomerCopy(notice: AbuseNotice): NoticeCopy {
	const signals = signalList(notice);
	const name = notice.resource.name;
	switch (notice.kind) {
		case AbuseNoticeKind.THROTTLED:
			return {
				subject: `${name} was slowed down`,
				heading: `${name} was slowed down`,
				paragraphs: [
					`The machine running ${name} saw network activity that looks like abuse: ${signals}.`,
					'Its bandwidth and new connections are limited. The limit ends by itself about 30 minutes after the activity stops. If an attack pattern goes on, the workload is stopped.',
				],
				note: `Case ${notice.caseId}.`,
				action: appeal(notice),
			};
		case AbuseNoticeKind.PAUSED:
			return {
				subject: `${name} was stopped`,
				heading: `${name} was stopped`,
				paragraphs: [
					`The machine running ${name} saw network activity that breaks the acceptable use policy: ${signals}.`,
					'It was stopped and its data is kept. Find and fix the cause first, for example a compromised app or a leaked password. Then open the case page to release it. The page shows from when you can do that: at once the first time, later if it happens again.',
				],
				note: `Case ${notice.caseId}.`,
				action: appeal(notice),
			};
		case AbuseNoticeKind.SUSPENDED:
			return {
				subject: `${name} was stopped and your organization suspended`,
				heading: `${name} was stopped and your organization suspended`,
				paragraphs: [
					`The machine running ${name} saw network activity that breaks the acceptable use policy: ${signals}.`,
					notice.automated
						? `This happened repeatedly, so your organization is suspended for ${REPEAT_ABUSE.suspensionDays} days. The suspension ends by itself and your data is kept.`
						: 'A person reviewed the case and suspended your organization. The workload stays stopped and its data is kept.',
				],
				note: `Case ${notice.caseId}.`,
				action: appeal(notice),
			};
		case AbuseNoticeKind.RESOLVED:
			return resolvedCustomerCopy(notice);
	}
	const summary = `${name} ${CUSTOMER_ACTION_SUMMARY[notice.kind]}`;
	return {
		subject: summary,
		heading: summary,
		paragraphs: [
			`The machine running ${name} saw network activity that looks like abuse: ${signals}.`,
			`After review, ${summary}.`,
		],
		note: `Case ${notice.caseId}.`,
		action: appeal(notice),
	};
}

function appealRejectedCopy(notice: AbuseNotice): NoticeCopy {
	const summary = `${notice.resource.name} ${CUSTOMER_ACTION_SUMMARY[notice.kind]}`;
	return {
		subject: summary,
		heading: summary,
		paragraphs: [
			STATEMENT_OF_REASONS.APPEAL_REJECTED,
			STATEMENT_OF_REASONS.OUT_OF_COURT,
		],
		note: `Case ${notice.caseId}.`,
		action: {
			label: 'View case',
			path: `${DASHBOARD_NOTICE_PATH.ABUSE_APPEALS}/${encodeURIComponent(notice.caseId)}`,
		},
	};
}

function reasonParagraph(
	category: AbuseReportCategory,
	{ resource }: AbuseNotice
) {
	if (RESTRICTED_REPORT_CATEGORIES.has(category)) {
		return `We acted on a report about content served from ${resource.name}, as our acceptable use policy and the law require.`;
	}
	return `We received a report that ${resource.name} was used for ${ABUSE_CATEGORY_LABEL[category]} and reviewed it against the acceptable use policy.`;
}

function reportCustomerCopy(
	notice: AbuseNotice,
	category: AbuseReportCategory
): NoticeCopy {
	const summary = `${notice.resource.name} ${CUSTOMER_ACTION_SUMMARY[notice.kind]}`;
	if (notice.kind === AbuseNoticeKind.RESOLVED) {
		return resolvedCustomerCopy(notice);
	}
	return {
		subject: summary,
		heading: summary,
		paragraphs: [
			reasonParagraph(category, notice),
			`As a result, ${summary}. Nothing else in your organization is affected unless this notice says your organization was suspended.`,
		],
		note: `Case ${notice.caseId}. You can appeal this decision; a person reviews every appeal.`,
		action: appeal(notice),
	};
}

function statementOfReasons({ category, automated }: AbuseNotice): string[] {
	return [
		category !== null && RESTRICTED_REPORT_CATEGORIES.has(category)
			? STATEMENT_OF_REASONS.LEGAL_GROUND
			: STATEMENT_OF_REASONS.CONTRACT_GROUND,
		automated ? STATEMENT_OF_REASONS.AUTOMATED : STATEMENT_OF_REASONS.HUMAN,
		STATEMENT_OF_REASONS.CASE_PAGE_APPEAL,
		STATEMENT_OF_REASONS.OUT_OF_COURT,
	];
}

function customerCopy(notice: AbuseNotice): NoticeCopy {
	if (notice.kind === AbuseNoticeKind.APPEAL_REJECTED) {
		return appealRejectedCopy(notice);
	}
	const copy =
		notice.category === null
			? detectorCustomerCopy(notice)
			: reportCustomerCopy(notice, notice.category);
	if (notice.kind === AbuseNoticeKind.RESOLVED) return copy;
	return {
		...copy,
		paragraphs: [...copy.paragraphs, ...statementOfReasons(notice)],
	};
}

function hostCopy(notice: AbuseNotice): NoticeCopy {
	const machine = notice.machineName ?? 'your machine';
	if (notice.kind === AbuseNoticeKind.RESOLVED) {
		return {
			subject: `Snapflow closed an abuse case on ${machine}`,
			heading: `Snapflow closed an abuse case on ${machine}`,
			paragraphs: [
				`The abuse case on a customer workload on ${machine} is closed.`,
			],
			note: `Case ${notice.caseId}. You do not need to do anything.`,
			action: viewMachine(notice),
		};
	}
	const cause =
		notice.category === null
			? `showed network activity that looks like abuse: ${signalList(notice)}`
			: 'was reported for abuse';
	if (notice.kind === AbuseNoticeKind.CASE_OPENED) {
		return {
			subject: `Snapflow opened an abuse case on ${machine}`,
			heading: `Snapflow opened an abuse case on ${machine}`,
			paragraphs: [
				`A customer workload on ${machine} ${cause}.`,
				`Snapflow ${HOST_ACTION_SUMMARY[notice.kind]} and will tell you when it acts on it or closes the case.`,
			],
			note: `Case ${notice.caseId}. You do not need to do anything.`,
			action: viewMachine(notice),
		};
	}
	return {
		subject: `Snapflow acted on a workload on ${machine}`,
		heading: `Snapflow acted on a workload on ${machine}`,
		paragraphs: [
			`A customer workload on ${machine} ${cause}.`,
			`Snapflow ${HOST_ACTION_SUMMARY[notice.kind]} to protect your network and IP address.`,
		],
		note: `Case ${notice.caseId}. You do not need to do anything.`,
		action: viewMachine(notice),
	};
}

export function abuseNoticeCopy(
	organizationName: string,
	notice: AbuseNotice
): NoticeCopy {
	const copy =
		notice.audience === AbuseNoticeAudience.CUSTOMER
			? customerCopy(notice)
			: hostCopy(notice);
	return { ...copy, subject: `${organizationName}: ${copy.subject}` };
}
