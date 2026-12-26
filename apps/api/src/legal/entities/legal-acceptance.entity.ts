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
	PrimaryKey,
	Property,
	Trigger,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { AUDIT_LOG_RETENTION_SETTING } from '../../audit/entities/audit-log.triggers';
import { SHA256_HEX_LENGTH } from '../../common/constants/digest.constants';
import {
	nullableColumn,
	textColumn,
	timestampColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { LegalAcceptanceKind } from '../enums/legal-acceptance-kind.enum';
import { LegalAcceptanceMethod } from '../enums/legal-acceptance-method.enum';

@Trigger({
	name: 'legal_acceptance_immutable',
	timing: 'before',
	events: ['update', 'delete'],
	body: `
		if TG_OP = 'DELETE' and current_setting('${AUDIT_LOG_RETENTION_SETTING.name}', true) = '${AUDIT_LOG_RETENTION_SETTING.value}' then
			return OLD;
		end if;
		raise exception 'Legal acceptance records are immutable.'
			using errcode = 'integrity_constraint_violation';
	`,
})
@Entity({ tableName: 'legal_acceptance' })
@Index({
	name: 'IDX_legal_acceptance_user_kind_accepted',
	expression:
		'create index "IDX_legal_acceptance_user_kind_accepted" on "legal_acceptance" ("userId", "kind", "acceptedAt" desc)',
})
@Index({
	name: 'IDX_legal_acceptance_organization_kind_accepted',
	expression:
		'create index "IDX_legal_acceptance_organization_kind_accepted" on "legal_acceptance" ("organizationId", "kind", "acceptedAt" desc) where "organizationId" is not null',
})
@Unique({
	name: 'UQ_legal_acceptance_request_key',
	properties: ['requestKey'],
})
@Check({
	name: 'CHK_legal_acceptance_kind',
	expression: `"kind" in (${sqlValueList(LegalAcceptanceKind)})`,
})
@Check({
	name: 'CHK_legal_acceptance_method',
	expression: `"method" in (${sqlValueList(LegalAcceptanceMethod)})`,
})
export class LegalAcceptance {
	[OptionalProps]?: 'acceptedAt' | 'requestKey';

	@PrimaryKey(uuidPrimaryKey)
	readonly id: string;

	@Property(uuidColumn('userId'))
	readonly userId: string;

	@Property(nullableColumn(uuidColumn('organizationId')))
	readonly organizationId: string | null;

	@Property(varcharColumn('kind'))
	readonly kind: LegalAcceptanceKind;

	@Property(varcharColumn('version'))
	readonly version: string;

	@Property({
		type: 'string',
		columnType: `char(${SHA256_HEX_LENGTH})`,
		fieldName: 'textSha256',
	})
	readonly textSha256: string;

	@Property({
		...timestampColumn('acceptedAt'),
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	readonly acceptedAt: Date;

	@Property(nullableColumn(varcharColumn('ipAddress')))
	readonly ipAddress: string | null;

	@Property(nullableColumn(textColumn('userAgent')))
	readonly userAgent: string | null;

	@Property(varcharColumn('method'))
	readonly method: LegalAcceptanceMethod;

	@Property(nullableColumn(varcharColumn('requestKey')))
	readonly requestKey: string | null = null;
}
