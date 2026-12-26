/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { DATABASE_ENGINE_PROFILES } from '@snapflow/schemas/database/constants/database-engine.constants';
import { DatabaseAccount } from '@snapflow/schemas/database/enums/database-account.enum';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import type {
	DatabaseConnectionDto,
	DatabaseCredentialsDto,
} from '../dto/database.dto';
import { DATABASE_ENGINES } from '../engines/database-engines';
import type {
	DatabaseEndpoint,
	DatabaseSecrets,
} from '../types/database-engine.types';
import type { DatabaseRecord } from './database.service';

export interface PendingPassword {
	account: DatabaseAccount;
	password: string;
	envelope: string;
}

@Injectable()
export class DatabaseCredentialService {
	constructor(private readonly cipher: ServiceSecretCipher) {}

	secrets({ service, database }: DatabaseRecord): DatabaseSecrets {
		return {
			password: this.cipher.open(
				service,
				ServiceSecretField.DATABASE_PASSWORD,
				database.encryptedPassword
			),
			rootPassword:
				database.encryptedRootPassword &&
				this.cipher.open(
					service,
					ServiceSecretField.DATABASE_ROOT_PASSWORD,
					database.encryptedRootPassword
				),
		};
	}

	pending({ service, database }: DatabaseRecord): PendingPassword | null {
		const { encryptedPendingPassword, pendingPasswordAccount } = database;
		return encryptedPendingPassword && pendingPasswordAccount
			? {
					account: pendingPasswordAccount,
					envelope: encryptedPendingPassword,
					password: this.cipher.open(
						service,
						ServiceSecretField.DATABASE_PENDING_PASSWORD,
						encryptedPendingPassword
					),
				}
			: null;
	}

	propose(
		{ service, database }: DatabaseRecord,
		account: DatabaseAccount,
		password: string
	): void {
		database.encryptedPendingPassword = this.cipher.seal(
			service,
			ServiceSecretField.DATABASE_PENDING_PASSWORD,
			password
		);
		database.pendingPasswordAccount = account;
		database.passwordChangeStartedAt = new Date();
	}

	store(
		{ service, database }: DatabaseRecord,
		account: DatabaseAccount,
		password: string
	): void {
		if (account === DatabaseAccount.ROOT) {
			database.encryptedRootPassword = this.cipher.seal(
				service,
				ServiceSecretField.DATABASE_ROOT_PASSWORD,
				password
			);
			return;
		}
		database.encryptedPassword = this.cipher.seal(
			service,
			ServiceSecretField.DATABASE_PASSWORD,
			password
		);
	}

	discardPending({ database }: Pick<DatabaseRecord, 'database'>): void {
		database.encryptedPendingPassword = null;
		database.pendingPasswordAccount = null;
		database.passwordChangeStartedAt = null;
		database.passwordSettlementTriedAt = null;
	}

	describe(
		record: DatabaseRecord,
		external: DatabaseEndpoint | null,
		certificateAuthority: string | null
	): DatabaseCredentialsDto {
		const { service, database } = record;
		const secrets = this.secrets(record);
		const connection = (
			endpoint: DatabaseEndpoint,
			tls: boolean
		): DatabaseConnectionDto => ({
			...endpoint,
			url: DATABASE_ENGINES[database.engine].connectionUrl(
				database,
				secrets,
				endpoint,
				tls
			),
		});
		return {
			databaseName: database.databaseName,
			databaseUser: database.databaseUser,
			...secrets,
			internal: connection(
				{
					host: service.appName,
					port: DATABASE_ENGINE_PROFILES[database.engine].port,
				},
				false
			),
			external: external && connection(external, certificateAuthority !== null),
			certificateAuthority,
		};
	}
}
