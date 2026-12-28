/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AbuseAppeal,
	AbuseCaseAction,
	AbuseReportCategory,
	AbuseSignalKind,
	type AppealAbuseDecision,
	type DmcaCounterNotice,
} from '@snapflow/api-client';
import { ABUSE_INTAKE_LIMITS } from '@snapflow/schemas/abuse/constants/abuse-intake.constants';
import * as z from 'zod';

type CounterNoticeStatement = {
	[Key in keyof DmcaCounterNotice]: DmcaCounterNotice[Key] extends true
		? Key
		: never;
}[keyof DmcaCounterNotice];

export type AbuseAppealValues = Pick<AppealAbuseDecision, 'appeal'> &
	Omit<DmcaCounterNotice, CounterNoticeStatement> &
	Record<CounterNoticeStatement, boolean>;

export type AbuseAppealTextField = {
	[Key in keyof AbuseAppealValues]: AbuseAppealValues[Key] extends string
		? Key
		: never;
}[keyof AbuseAppealValues];

export type AbuseAppealStatement = Exclude<
	keyof AbuseAppealValues,
	AbuseAppealTextField
>;

export const ABUSE_APPEAL_TEXT_LIMITS = {
	appeal: ABUSE_INTAKE_LIMITS.maximumTextLength,
	removedMaterial: ABUSE_INTAKE_LIMITS.maximumTextLength,
	address: ABUSE_INTAKE_LIMITS.maximumTextLength,
	phone: ABUSE_INTAKE_LIMITS.maximumNameLength,
	signature: ABUSE_INTAKE_LIMITS.maximumSignatureLength,
} as const satisfies Record<AbuseAppealTextField, number>;

export const EMPTY_ABUSE_APPEAL: AbuseAppealValues = {
	appeal: '',
	removedMaterial: '',
	address: '',
	phone: '',
	signature: '',
	goodFaithMistake: false,
	consentToJurisdiction: false,
};

export const ABUSE_CATEGORY_LABEL = {
	[AbuseReportCategory.Phishing]: 'Phishing',
	[AbuseReportCategory.Malware]: 'Malware',
	[AbuseReportCategory.Csam]: 'Child sexual abuse material',
	[AbuseReportCategory.NonConsensualImagery]: 'Non-consensual intimate imagery',
	[AbuseReportCategory.Copyright]: 'Copyright infringement',
	[AbuseReportCategory.Trademark]: 'Trademark infringement',
	[AbuseReportCategory.NetworkAbuse]: 'Network abuse',
	[AbuseReportCategory.ThreatToLife]: 'Threat to life or safety',
	[AbuseReportCategory.Other]: 'Other abuse',
} as const satisfies Record<AbuseReportCategory, string>;

export const ABUSE_SIGNAL_LABEL = {
	[AbuseSignalKind.MiningPoolDns]: 'Mining pool lookup',
	[AbuseSignalKind.MiningPoolConnection]: 'Mining pool connection',
	[AbuseSignalKind.StratumHandshake]: 'Mining handshake',
	[AbuseSignalKind.MiningProfile]: 'Mining traffic pattern',
	[AbuseSignalKind.HorizontalScan]: 'Address scan',
	[AbuseSignalKind.VerticalScan]: 'Port scan',
	[AbuseSignalKind.FailedConnections]: 'Failing connections',
	[AbuseSignalKind.BruteForce]: 'Login brute force',
	[AbuseSignalKind.SmtpAttempts]: 'Direct mail',
	[AbuseSignalKind.ConnectionFlood]: 'Connection flood',
	[AbuseSignalKind.PacketFlood]: 'Packet flood',
	[AbuseSignalKind.DnsFlood]: 'DNS flood',
	[AbuseSignalKind.ReflectionAttempts]: 'Reflection traffic',
	[AbuseSignalKind.ProxyRelay]: 'Proxy relay',
} as const satisfies Record<AbuseSignalKind, string>;

export const ABUSE_ACTION_LABEL = {
	[AbuseCaseAction.DisablePreview]: 'Preview disabled',
	[AbuseCaseAction.TightenCaps]: 'Network bandwidth tightly limited',
	[AbuseCaseAction.BlockEgress]: 'Outbound traffic blocked',
	[AbuseCaseAction.PauseSandbox]: 'Stopped',
	[AbuseCaseAction.TerminateSandbox]: 'Deleted',
	[AbuseCaseAction.SuspendOrganization]: 'Organization suspended',
	[AbuseCaseAction.Refer]: 'Referred to the authorities',
} as const satisfies Record<AbuseCaseAction, string>;

const LIST_SEPARATOR = ', ';
const NO_CATEGORY_LABEL = 'Automatic abuse detection';

function requiredText(message: string) {
	return z.string().trim().min(1, message);
}

function confirmedStatement(message: string) {
	return z.boolean().refine((checked): checked is true => checked, message);
}

const APPEAL_SCHEMA = z.object({
	appeal: requiredText('Explain why the decision should be reversed.'),
	removedMaterial: z.string(),
	address: z.string(),
	phone: z.string(),
	signature: z.string(),
	goodFaithMistake: z.boolean(),
	consentToJurisdiction: z.boolean(),
});

const COUNTER_NOTICE_SCHEMA = APPEAL_SCHEMA.extend({
	removedMaterial: requiredText(
		'Identify the removed material and where it appeared.'
	),
	address: requiredText('Enter your postal address.'),
	phone: requiredText('Enter your telephone number.'),
	signature: requiredText('Type your full legal name as your signature.'),
	goodFaithMistake: confirmedStatement(
		'Confirm the statement made under penalty of perjury.'
	),
	consentToJurisdiction: confirmedStatement(
		'Confirm your consent to jurisdiction.'
	),
});

export function abuseAppealSchema(counterNoticeRequired: boolean) {
	return counterNoticeRequired ? COUNTER_NOTICE_SCHEMA : APPEAL_SCHEMA;
}

export function categoriesLabel(appeal: AbuseAppeal): string {
	return appeal.categories.length > 0
		? appeal.categories
				.map((category) => ABUSE_CATEGORY_LABEL[category])
				.join(LIST_SEPARATOR)
		: NO_CATEGORY_LABEL;
}

export function findingsLabel(appeal: AbuseAppeal): string {
	return appeal.findings
		.map((finding) => ABUSE_SIGNAL_LABEL[finding.kind])
		.join(LIST_SEPARATOR);
}

export function toAppealAbuseDecision(
	values: AbuseAppealValues,
	counterNoticeRequired: boolean
): AppealAbuseDecision {
	if (!counterNoticeRequired) return { appeal: values.appeal.trim() };
	const { appeal, ...counterNotice } = COUNTER_NOTICE_SCHEMA.parse(values);
	return { appeal, counterNotice };
}
