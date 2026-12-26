/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { BANNED_HARDWARE_REASON_MAX_LENGTH } from '@snapflow/schemas/machine/constants/banned-hardware.constants';
import { AbuseCase } from '../../abuse/entities/abuse-case.entity';
import { BILLING_COLUMN_LENGTH } from '../../billing/constants/billing.constants';
import {
	createdAtColumn,
	timestampColumn,
	uuidColumn,
	uuidPrimaryKey,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Machine } from '../../machine/entities/machine.entity';
import { FingerprintKind } from '../enums/fingerprint-kind.enum';
import { VerificationReview } from './verification-review.entity';

@Entity({ tableName: 'banned_hardware' })
@Unique({
	name: 'UQ_banned_hardware_component',
	properties: ['kind', 'valueDigest'],
})
@Index({ name: 'IDX_banned_hardware_review', properties: ['reviewAt'] })
@Check({
	name: 'CHK_banned_hardware_kind',
	expression: `"kind" in (${sqlValueList(FingerprintKind)})`,
})
export class BannedHardware {
	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property({ type: 'string', columnType: 'varchar', fieldName: 'kind' })
	kind: FingerprintKind;

	@Property({
		type: 'string',
		columnType: `varchar(${BILLING_COLUMN_LENGTH.EVIDENCE_DIGEST})`,
		fieldName: 'valueDigest',
	})
	valueDigest: string;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_banned_hardware_machine',
	})
	machineId: string | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${BANNED_HARDWARE_REASON_MAX_LENGTH})`,
		fieldName: 'reason',
	})
	reason: string;

	@ManyToOne({
		entity: () => AbuseCase,
		mapToPk: true,
		joinColumn: 'abuseCaseId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_banned_hardware_abuse_case',
	})
	abuseCaseId: string | null = null;

	@ManyToOne({
		entity: () => VerificationReview,
		mapToPk: true,
		joinColumn: 'verificationReviewId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_banned_hardware_verification_review',
	})
	verificationReviewId: string | null = null;

	@Property(uuidColumn('bannedBy'))
	bannedBy: string;

	@Property({ ...createdAtColumn, fieldName: 'bannedAt' })
	bannedAt: Date;

	@Property(timestampColumn('reviewAt'))
	reviewAt: Date;
}
