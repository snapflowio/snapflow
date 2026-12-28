/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import type { Hash } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { User } from '../../../user/entities/user.entity';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';
import type { SanctionsCaseSource } from '../../types/sanctions.types';
import {
	amountColumn,
	createdAtColumn,
	hashColumn,
	jsonColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';

export const OPEN_SANCTIONS_CASE_STATUSES = [
	SanctionsCaseStatus.PENDING_REVIEW,
	SanctionsCaseStatus.CONFIRMED,
	SanctionsCaseStatus.DELISTING_CANDIDATE,
] as const satisfies readonly SanctionsCaseStatus[];

@Entity({ tableName: 'sanctions_case' })
@Index({
	name: 'IDX_sanctions_case_open_organization',
	expression: `create index "IDX_sanctions_case_open_organization" on "sanctions_case" ("organizationId") where "status" in (${sqlValueList(OPEN_SANCTIONS_CASE_STATUSES)})`,
})
@Index({
	name: 'IDX_sanctions_case_subject',
	properties: ['subjectType', 'subjectId'],
})
@Index({
	name: 'IDX_sanctions_case_review_due',
	properties: ['status', 'reviewDueAt'],
})
@Check({
	name: 'CHK_sanctions_case_side',
	expression: `"side" in (${sqlValueList(SanctionsCaseSide)})`,
})
@Check({
	name: 'CHK_sanctions_case_strength',
	expression: `"strength" in (${sqlValueList(SanctionsCaseStrength)})`,
})
@Check({
	name: 'CHK_sanctions_case_status',
	expression: `"status" in (${sqlValueList(SanctionsCaseStatus)})`,
})
@Index({
	name: 'UQ_sanctions_case_open_subject',
	expression: `create unique index "UQ_sanctions_case_open_subject" on "sanctions_case" ("organizationId", "subjectType", "subjectId") nulls not distinct where "status" in (${sqlValueList(OPEN_SANCTIONS_CASE_STATUSES)})`,
})
@Check({
	name: 'CHK_sanctions_case_blocked_property',
	expression:
		'"blockedUnpostedMicroUsd" >= 0 and "blockedPropertyMicroUsd" >= "blockedUnpostedMicroUsd"',
})
export class SanctionsCase {
	[OptionalProps]?: 'id' | 'openedAt' | 'sources' | 'enforcedState';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctions_case_organization',
	})
	organizationId: string | null;

	@Property(varcharColumn('side'))
	side: SanctionsCaseSide;

	@Property(varcharColumn('subjectType'))
	subjectType: string;

	@Property(varcharColumn('subjectId'))
	subjectId: string;

	@Property(varcharColumn('strength'))
	strength: SanctionsCaseStrength;

	@Property({ ...jsonColumn('sources'), defaultRaw: `'[]'` })
	sources: SanctionsCaseSource[] = [];

	@Property(varcharColumn('status'))
	status: SanctionsCaseStatus;

	@Property({ ...createdAtColumn, fieldName: 'openedAt' })
	openedAt: Date;

	@Property(timestampColumn('reviewDueAt'))
	reviewDueAt: Date;

	@Property({ ...timestampColumn('decidedAt'), nullable: true })
	decidedAt: Date | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'decidedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctions_case_decided_by',
	})
	decidedByUserId: string | null;

	@Property({ ...textColumn('decisionNote'), nullable: true })
	decisionNote: string | null;

	@Property({ ...varcharColumn('licenceNumber'), nullable: true })
	licenceNumber: string | null;

	@Property({ ...timestampColumn('servicesStoppedAt'), nullable: true })
	servicesStoppedAt: Date | null;

	@Property({ ...hashColumn('depositsDeniedTxHash'), nullable: true })
	depositsDeniedTxHash: Hash | null;

	@Property(amountColumn('blockedPropertyMicroUsd'))
	blockedPropertyMicroUsd: string;

	@Property(amountColumn('blockedUnpostedMicroUsd'))
	blockedUnpostedMicroUsd: string;

	@Property({ ...varcharColumn('enforcedState'), nullable: true })
	enforcedState: string | null = null;
}
