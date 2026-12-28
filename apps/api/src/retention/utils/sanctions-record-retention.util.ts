/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MetadataStorage } from '@mikro-orm/core';
import { BlockedPropertyBatch } from '../../settlement/entities/sanctions/blocked-property-batch.entity';
import { OfacReport } from '../../settlement/entities/sanctions/ofac-report.entity';
import { SanctionsAppeal } from '../../settlement/entities/sanctions/sanctions-appeal.entity';
import {
	OPEN_SANCTIONS_CASE_STATUSES,
	SanctionsCase,
} from '../../settlement/entities/sanctions/sanctions-case.entity';
import { SanctionsRejection } from '../../settlement/entities/sanctions/sanctions-rejection.entity';
import { SanctionsSubject } from '../../settlement/entities/sanctions/sanctions-subject.entity';
import { SanctionsCaseStatus } from '../../settlement/enums/sanctions/sanctions-case-status.enum';
import { SanctionsSubjectKind } from '../../settlement/enums/sanctions/sanctions-subject-kind.enum';
import { SCRUBBED_PERSONAL_DATA } from '../constants/data-retention.constants';
import type {
	RetentionCondition,
	RetentionScrubTarget,
	RetentionTarget,
	SanctionsRetentionPeriods,
} from '../types/retention-target.types';
import { deletedOrganization } from './personal-data-retention.util';
import { unreferencedGuards } from './retention-reference.util';
import { olderThanDays } from './retention-sql.util';

const GUARD_SEPARATOR = '\n\t\tAND ';

const OPEN_STATUSES: ReadonlySet<SanctionsCaseStatus> = new Set(
	OPEN_SANCTIONS_CASE_STATUSES
);

const CLOSED_SANCTIONS_CASE_STATUSES = Object.values(
	SanctionsCaseStatus
).filter((status) => !OPEN_STATUSES.has(status));

const CLOSED_STATUS_PLACEHOLDERS = CLOSED_SANCTIONS_CASE_STATUSES.map(
	() => '?'
).join(', ');

export function closedSanctionsCaseOlderThan(
	caseColumn: string,
	recordRetentionDays: number
): RetentionCondition {
	return {
		sql: `EXISTS (SELECT 1 FROM sanctions_case closed_case
			WHERE closed_case.id = ${caseColumn}
			  AND closed_case.status IN (${CLOSED_STATUS_PLACEHOLDERS})
			  AND ${olderThanDays('closed_case."decidedAt"')})`,
		bindings: [...CLOSED_SANCTIONS_CASE_STATUSES, recordRetentionDays],
	};
}

export function sanctionsRecordPruneTargets(
	metadata: MetadataStorage,
	{ recordRetentionDays }: SanctionsRetentionPeriods
): RetentionTarget[] {
	const closedCase = closedSanctionsCaseOlderThan(
		'target."caseId"',
		recordRetentionDays
	);
	return [
		{
			label: 'appeals of closed sanctions cases',
			entity: SanctionsAppeal,
			where: closedCase.sql,
			bindings: closedCase.bindings,
		},
		{
			label: 'reported sanctions rejections',
			entity: SanctionsRejection,
			where: [
				`EXISTS (SELECT 1 FROM ofac_report filed_report
					WHERE filed_report.id = target."reportId"
					  AND filed_report."recordsUntil" < transaction_timestamp())`,
				`(target."caseId" IS NULL OR ${closedCase.sql})`,
			].join(GUARD_SEPARATOR),
			bindings: closedCase.bindings,
		},
		{
			label: 'filed OFAC reports',
			entity: OfacReport,
			where: [
				'target."recordsUntil" < transaction_timestamp()',
				...unreferencedGuards(metadata, metadata.get(OfacReport)),
			].join(GUARD_SEPARATOR),
			bindings: [],
		},
		{
			label: 'blocked property batches of closed sanctions cases',
			entity: BlockedPropertyBatch,
			where: [
				closedCase.sql,
				`NOT EXISTS (SELECT 1 FROM sanctions_case holding_case
					WHERE holding_case.id = target."caseId"
					  AND holding_case."blockedPropertyMicroUsd" > 0)`,
			].join(GUARD_SEPARATOR),
			bindings: closedCase.bindings,
		},
		{
			label: 'closed sanctions cases',
			entity: SanctionsCase,
			where: [
				`target.status IN (${CLOSED_STATUS_PLACEHOLDERS})`,
				olderThanDays('target."decidedAt"'),
				...unreferencedGuards(metadata, metadata.get(SanctionsCase)),
			].join(GUARD_SEPARATOR),
			bindings: [...CLOSED_SANCTIONS_CASE_STATUSES, recordRetentionDays],
		},
		{
			label: 'sanctions subjects of deleted accounts without a case',
			entity: SanctionsSubject,
			where: [
				`NOT EXISTS (SELECT 1 FROM sanctions_case subject_case
					WHERE subject_case."subjectType" = target.kind
					  AND subject_case."subjectId" = target.id::text)`,
				`(${deletedOrganization('target."organizationId"')}
					OR (target.kind = ? AND NOT EXISTS (SELECT 1 FROM "user" account
						WHERE account.id::text = target.reference)))`,
			].join(GUARD_SEPARATOR),
			bindings: [SanctionsSubjectKind.USER],
		},
	];
}

export function sanctionsRecordScrubTargets({
	appealRetentionDays,
}: SanctionsRetentionPeriods): RetentionScrubTarget[] {
	return [
		{
			label: 'evidence of decided sanctions appeals',
			entity: SanctionsAppeal,
			where: `${olderThanDays('target."decidedAt"')}
				AND target.text <> '${SCRUBBED_PERSONAL_DATA.SANCTIONS_APPEAL_TEXT}'`,
			bindings: [appealRetentionDays],
			assignments: `text = '${SCRUBBED_PERSONAL_DATA.SANCTIONS_APPEAL_TEXT}'`,
		},
	];
}
