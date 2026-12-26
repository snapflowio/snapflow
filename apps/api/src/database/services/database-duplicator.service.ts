/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { wrap } from '@mikro-orm/core';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { ServiceSecretField } from '../../service/services/configuration/service-secret-cipher.service';
import { ServiceKindRegistry } from '../../service/services/service-kind.registry';
import type { ServiceDuplication } from '../../service/types/service-duplication.types';
import { Database } from '../entities/database.entity';
import { DatabaseTlsService } from './database-tls.service';

@Injectable()
export class DatabaseDuplicator implements OnModuleInit {
	constructor(
		private readonly kinds: ServiceKindRegistry,
		private readonly tls: DatabaseTlsService
	) {}

	onModuleInit(): void {
		this.kinds.registerDuplicator(ServiceKind.DATABASE, (duplication) =>
			this.duplicate(duplication)
		);
	}

	private async duplicate({
		manager,
		source,
		copy,
		reseal,
	}: ServiceDuplication): Promise<void> {
		const database = await manager.findOne(Database, { service: source.id });
		if (!database) return;
		const duplicate = manager.create(Database, {
			...wrap(database).toObject(),
			service: copy,
			tlsCertificate: null,
			encryptedTlsKey: null,
			encryptedPendingPassword: null,
			pendingPasswordAccount: null,
			passwordChangeStartedAt: null,
			passwordSettlementTriedAt: null,
			encryptedPassword: reseal(
				ServiceSecretField.DATABASE_PASSWORD,
				database.encryptedPassword
			),
			encryptedRootPassword: reseal(
				ServiceSecretField.DATABASE_ROOT_PASSWORD,
				database.encryptedRootPassword
			),
		});
		await this.tls.ensure(manager, { service: copy, database: duplicate });
	}
}
