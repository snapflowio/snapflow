/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { LEGAL_POLICY, LegalDocumentKind } from '@snapflow/legal';
import { ORGANIZATION_ROLE } from '@snapflow/organization-access';

export const LegalChangeNoticeEvents = {
	NOTICE: 'legal.notice.change',
} as const;

export const LEGAL_CHANGE_NOTICE = {
	JOB: 'legal-change-notice',
	EXPRESSION: CronExpression.EVERY_HOUR,
	LOCK_TTL_SECONDS: 300,
	BATCH_SIZE: 500,
	MAXIMUM_BATCHES: 20,
} as const;

export const LegalChangeNoticeAudience = {
	USERS: 'users',
	HOST_MEMBERS: 'host_members',
	ORGANIZATION_ADMINS: 'organization_admins',
} as const;

export type LegalChangeNoticeAudience =
	(typeof LegalChangeNoticeAudience)[keyof typeof LegalChangeNoticeAudience];

export const LEGAL_CHANGE_NOTICE_ADMIN_ROLES = [
	ORGANIZATION_ROLE.OWNER,
	ORGANIZATION_ROLE.ADMIN,
] as const;

interface LegalChangeNoticePolicy {
	readonly audience: LegalChangeNoticeAudience;
	readonly noticeDays: number;
}

export const LEGAL_CHANGE_NOTICE_POLICY: Readonly<
	Record<LegalDocumentKind, LegalChangeNoticePolicy>
> = {
	[LegalDocumentKind.TERMS]: {
		audience: LegalChangeNoticeAudience.USERS,
		noticeDays: LEGAL_POLICY.CHANGE_NOTICE_DAYS,
	},
	[LegalDocumentKind.PRIVACY]: {
		audience: LegalChangeNoticeAudience.USERS,
		noticeDays: LEGAL_POLICY.CHANGE_NOTICE_DAYS,
	},
	[LegalDocumentKind.CONSUMER_INFORMATION]: {
		audience: LegalChangeNoticeAudience.USERS,
		noticeDays: LEGAL_POLICY.CHANGE_NOTICE_DAYS,
	},
	[LegalDocumentKind.HOST_TERMS]: {
		audience: LegalChangeNoticeAudience.HOST_MEMBERS,
		noticeDays: LEGAL_POLICY.HOST_CHANGE_NOTICE_DAYS,
	},
	[LegalDocumentKind.DPA]: {
		audience: LegalChangeNoticeAudience.ORGANIZATION_ADMINS,
		noticeDays: LEGAL_POLICY.CHANGE_NOTICE_DAYS,
	},
	[LegalDocumentKind.SUBPROCESSORS]: {
		audience: LegalChangeNoticeAudience.ORGANIZATION_ADMINS,
		noticeDays: LEGAL_POLICY.SUBPROCESSOR_NOTICE_DAYS,
	},
};

export const LEGAL_CHANGE_NOTICE_DATE_FORMAT = new Intl.DateTimeFormat(
	'en-US',
	{ dateStyle: 'long', timeZone: 'UTC' }
);

const CONTRACT_CHOICE =
	'If you do not agree, you may close your account and withdraw your Balance before the change takes effect. From that date, the dashboard asks you to accept the new version before you continue.';

export const LEGAL_CHANGE_OBJECTION_KINDS: ReadonlySet<LegalDocumentKind> =
	new Set([LegalDocumentKind.DPA, LegalDocumentKind.SUBPROCESSORS]);

export const LEGAL_CHANGE_NOTICE_COPY = {
	ACTION_LABEL: 'Read the new version',
	CHANGES_INTRO: 'The main changes:',
	NOTE: 'The current version stays in force until the new one takes effect.',
	FOOTER:
		'You received this email because Snapflow tells every affected account about changes to its legal documents.',
	objectionContact: (email: string) => `Send objections to ${email}.`,
	CHOICE: {
		[LegalDocumentKind.TERMS]: CONTRACT_CHOICE,
		[LegalDocumentKind.CONSUMER_INFORMATION]: CONTRACT_CHOICE,
		[LegalDocumentKind.PRIVACY]:
			'You can read the new version on our website before then. Nothing changes until that date.',
		[LegalDocumentKind.HOST_TERMS]:
			'If you do not agree, you can withdraw your Machines before the change takes effect. From that date, the dashboard asks you to accept the new version before you list a Machine again.',
		[LegalDocumentKind.DPA]: `You may object by email within ${LEGAL_POLICY.SUBPROCESSOR_OBJECTION_DAYS} days of this notice, on reasonable data protection grounds. If we cannot resolve the objection, you may end the affected Services without penalty before the change takes effect.`,
		[LegalDocumentKind.SUBPROCESSORS]: `You may object by email within ${LEGAL_POLICY.SUBPROCESSOR_OBJECTION_DAYS} days of this notice, giving your reasons. If we cannot resolve the objection, you may end the affected Services without penalty before the change takes effect.`,
	},
} as const satisfies {
	ACTION_LABEL: string;
	CHANGES_INTRO: string;
	NOTE: string;
	FOOTER: string;
	objectionContact: (email: string) => string;
	CHOICE: Record<LegalDocumentKind, string>;
};
