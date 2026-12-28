/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import type { DatabaseSecrets } from '../../database/types/database-engine.types';
import type { Service } from '../../service/entities/service.entity';

export interface DatabaseSelection {
	serviceName?: string | null;
	engine?: DatabaseEngine | null;
	databaseUser?: string | null;
	databasePassword?: string | null;
}

export interface DatabaseAccount {
	databaseUser: string;
	secrets: DatabaseSecrets;
}

export interface DatabaseTarget extends DatabaseAccount {
	service: Service;
	engine: DatabaseEngine;
	container: string;
	defaultDatabaseName: string | null;
	version: string | null;
}

export interface DatabaseTargetProvider {
	resolve(
		service: Service,
		selection: DatabaseSelection,
		manager: EntityManager
	): Promise<DatabaseTarget>;

	engine(
		service: Service,
		container: string | undefined,
		manager: EntityManager
	): Promise<DatabaseEngine | null>;
}

export interface ContainerDatabase {
	defaultUser: string;
	account: DatabaseAccount | null;
	defaultDatabaseName: string | null;
}
