/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DatabaseAccount } from '@snapflow/schemas/database/enums/database-account.enum';
import type { ContainerHealthCheck } from '../../machine/dto/contract/workload-pod.dto';
import type { ServiceRuntime } from '../../service/types/service-runtime.types';
import type { Database } from '../entities/database.entity';

export interface DatabaseSecrets {
	password: string;
	rootPassword: string | null;
}

export interface DatabaseVersion {
	major: number;
	minor: number | null;
}

export interface DatabaseEndpoint {
	host: string;
	port: number;
}

export interface DatabasePasswordChange {
	account: DatabaseAccount;
	databaseUser: string;
	secrets: DatabaseSecrets;
	next: string;
}

export interface DatabaseTlsFiles {
	certificate: string;
	key: string;
	certificateAuthority: string;
}

export interface DatabaseTlsSupport {
	readonly port: number;
	readonly launchers: readonly string[] | null;
}

export interface DatabaseCommand {
	command: string[];
	env: Record<string, string>;
}

export interface DatabaseEngineDefinition {
	readonly dataPath: string;
	readonly dataPathVariable: string | null;
	readonly versionVariable: string | null;
	readonly healthCheck: ContainerHealthCheck;
	readonly stopGracePeriodSeconds: number;
	readonly changePassword:
		| ((change: DatabasePasswordChange) => DatabaseCommand)
		| null;
	readonly tls: DatabaseTlsSupport | null;
	runtime(
		database: Database,
		secrets: DatabaseSecrets,
		tls: boolean
	): ServiceRuntime;
	connectionUrl(
		database: Database,
		secrets: DatabaseSecrets,
		endpoint: DatabaseEndpoint,
		tls: boolean
	): string;
	upgradeBlocker(from: DatabaseVersion, to: DatabaseVersion): string | null;
}
