/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PrimaryKeyProp, type Rel } from '@mikro-orm/core';
import {
	Check,
	Entity,
	OneToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import { DatabaseAccount } from '@snapflow/schemas/database/enums/database-account.enum';
import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { SqldNode } from '@snapflow/schemas/database/enums/sqld-node.enum';
import {
	booleanColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Service } from '../../service/entities/service.entity';

@Entity({ tableName: 'database' })
@Check({
	name: 'CHK_database_engine',
	expression: `"engine" in (${sqlValueList(DatabaseEngine)})`,
})
@Check({
	name: 'CHK_database_pending_password_account',
	expression: `"pendingPasswordAccount" is null or "pendingPasswordAccount" in (${sqlValueList(DatabaseAccount)})`,
})
@Check({
	name: 'CHK_database_pending_password',
	expression:
		'num_nulls("encryptedPendingPassword", "pendingPasswordAccount", "passwordChangeStartedAt") in (0, 3)',
})
@Check({
	name: 'CHK_database_tls_certificate',
	expression:
		'num_nulls("tlsCertificate", "encryptedTlsKey") in (0, 2) and (not "tlsEnabled" or "tlsCertificate" is not null)',
})
@Check({
	name: 'CHK_database_sqld_node',
	expression: `"sqldNode" is null or "sqldNode" in (${sqlValueList(SqldNode)})`,
})
export class Database {
	[PrimaryKeyProp]?: 'service';

	@OneToOne({
		entity: () => Service,
		primary: true,
		owner: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_database_service',
	})
	service: Rel<Service>;

	@Property(varcharColumn('engine'))
	engine: DatabaseEngine;

	@Property(textColumn('image'))
	image: string;

	@Property(nullableColumn(textColumn('databaseName')))
	databaseName: string | null = null;

	@Property(textColumn('databaseUser'))
	databaseUser: string;

	@Property(nullableColumn(textColumn('encryptedPassword')))
	encryptedPassword: string | null = null;

	@Property(nullableColumn(textColumn('encryptedRootPassword')))
	encryptedRootPassword: string | null = null;

	@Property(nullableColumn(textColumn('encryptedPendingPassword')))
	encryptedPendingPassword: string | null = null;

	@Property(nullableColumn(varcharColumn('pendingPasswordAccount')))
	pendingPasswordAccount: DatabaseAccount | null = null;

	@Property(nullableColumn(timestampColumn('passwordChangeStartedAt')))
	passwordChangeStartedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('passwordSettlementTriedAt')))
	passwordSettlementTriedAt: Date | null = null;

	@Property({ ...booleanColumn('rollbackActive'), default: false })
	rollbackActive = false;

	@Property({ ...booleanColumn('replicaSets'), default: false })
	replicaSets = false;

	@Property(nullableColumn(varcharColumn('sqldNode')))
	sqldNode: SqldNode | null = null;

	@Property(nullableColumn(textColumn('sqldPrimaryUrl')))
	sqldPrimaryUrl: string | null = null;

	@Property({ ...booleanColumn('enableNamespaces'), default: false })
	enableNamespaces = false;

	@Property({ ...booleanColumn('tlsEnabled'), default: false })
	tlsEnabled = false;

	@Property(nullableColumn(textColumn('tlsCertificate')))
	tlsCertificate: string | null = null;

	@Property(nullableColumn(textColumn('encryptedTlsKey')))
	encryptedTlsKey: string | null = null;
}
