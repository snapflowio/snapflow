/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { DatabaseAccount } from '@snapflow/schemas/database/enums/database-account.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { errorMessage } from '../../common/utils/error/error.util';
import { Deployment } from '../../deployment/entities/deployment.entity';
import { JobSettlementService } from '../../machine-job/services/job-settlement.service';
import type { Service } from '../../service/entities/service.entity';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import { ServiceRolloutService } from '../../service/services/rollout/service-rollout.service';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import { volumeDatabaseData } from '../../volume/queries/volume-database-data.query';
import { WorkloadCommandService } from '../../workload/services/runtime/workload-command.service';
import {
	DATABASE_PASSWORD_ABANDONED_REASON,
	DATABASE_PASSWORD_COMMAND_SECONDS,
	DATABASE_PASSWORD_EXIT,
	DATABASE_PASSWORD_SETTLEMENT,
	DATABASE_PASSWORD_WAIT_SECONDS,
} from '../constants/database-password.constants';
import type { ChangeDatabasePasswordDto } from '../dto/database.dto';
import { DATABASE_ENGINES } from '../engines/database-engines';
import { Database } from '../entities/database.entity';
import { DatabasePasswordOutcome } from '../enums/database-password-outcome.enum';
import { DATABASE_ERRORS } from '../exceptions/database-rule.exception';
import { pendingDatabasePasswords } from '../queries/pending-database-password.query';
import type { DatabaseCommand } from '../types/database-engine.types';
import { newDatabasePassword } from '../utils/database-password.util';
import { unsupportedPasswordCharacters } from '../utils/database-password-rule.util';
import { tlsServed } from '../utils/database-tls-state.util';
import { type DatabaseRecord, DatabaseService } from './database.service';
import {
	DatabaseCredentialService,
	type PendingPassword,
} from './database-credential.service';

const EXIT_OUTCOMES: ReadonlyMap<number, DatabasePasswordOutcome> = new Map([
	[DATABASE_PASSWORD_EXIT.APPLIED, DatabasePasswordOutcome.APPLIED],
	[DATABASE_PASSWORD_EXIT.KEPT, DatabasePasswordOutcome.KEPT],
	[DATABASE_PASSWORD_EXIT.REJECTED, DatabasePasswordOutcome.REJECTED],
]);

@Injectable()
export class DatabasePasswordService {
	private readonly logger = new Logger(DatabasePasswordService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly databases: DatabaseService,
		private readonly credentials: DatabaseCredentialService,
		private readonly workloads: ServiceWorkloadService,
		private readonly commands: WorkloadCommandService,
		private readonly jobs: JobSettlementService,
		private readonly rollout: ServiceRolloutService,
		private readonly actions: ServiceActionService
	) {}

	async change(
		organizationId: string,
		databaseId: string,
		{ account, password }: ChangeDatabasePasswordDto
	): Promise<void> {
		const next = password ?? newDatabasePassword();
		const record = await this.begin(organizationId, databaseId, account, next);
		const pending = this.credentials.pending(record);
		if (!pending) return;
		const { outcome, failure } = await this.apply(record, pending);
		await this.conclude(record, pending, outcome);
		if (outcome === DatabasePasswordOutcome.APPLIED) return;
		if (outcome === DatabasePasswordOutcome.KEPT) {
			throw failure instanceof HttpException
				? failure
				: DATABASE_ERRORS.passwordChangeFailed(failure);
		}
		throw outcome === DatabasePasswordOutcome.REJECTED
			? DATABASE_ERRORS.passwordRejected()
			: DATABASE_ERRORS.passwordChangePending();
	}

	async settlePending(): Promise<void> {
		const manager = this.entityManager.fork();
		const pending = await pendingDatabasePasswords(
			manager,
			new Date(
				Date.now() -
					DATABASE_PASSWORD_SETTLEMENT.AFTER_SECONDS * MILLISECONDS_PER_SECOND
			),
			DATABASE_PASSWORD_SETTLEMENT.BATCH_SIZE
		);
		for (const { organizationId, serviceId } of pending) {
			try {
				await manager.nativeUpdate(
					Database,
					{ service: serviceId },
					{ passwordSettlementTriedAt: new Date() }
				);
				await this.settle(organizationId, serviceId);
			} catch (error) {
				this.logger.warn(
					`Could not settle the password change of database ${serviceId}: ${errorMessage(error)}`
				);
			}
		}
	}

	private begin(
		organizationId: string,
		databaseId: string,
		account: DatabaseAccount,
		next: string
	): Promise<DatabaseRecord> {
		return this.entityManager.fork().transactional(async (manager) => {
			const record = await this.databases.require(
				manager,
				organizationId,
				databaseId,
				LockMode.PESSIMISTIC_WRITE
			);
			const { service, database } = record;
			if (
				account === DatabaseAccount.ROOT &&
				database.encryptedRootPassword === null
			) {
				throw DATABASE_ERRORS.rootUserUnsupported();
			}
			const characters = unsupportedPasswordCharacters(database.engine, next);
			if (characters.length > 0) {
				throw DATABASE_ERRORS.passwordCharactersUnsupported(
					database.engine,
					characters
				);
			}
			if (this.credentials.pending(record)) {
				throw DATABASE_ERRORS.passwordChangePending();
			}
			const deploying = await manager.count(Deployment, {
				serviceId: service.id,
				status: DeploymentStatus.RUNNING,
			});
			if (deploying > 0) throw DATABASE_ERRORS.deploymentInProgress();
			if (!(await this.holdsData(manager, service))) {
				this.credentials.store(record, account, next);
				return record;
			}
			if (!(await this.workloads.ready(service.id))) {
				throw DATABASE_ERRORS.notRunning();
			}
			this.credentials.propose(record, account, next);
			return record;
		});
	}

	private async holdsData(
		manager: EntityManager,
		service: Service
	): Promise<boolean> {
		if (!service.dataVolumeId) return false;
		if (await volumeDatabaseData(manager, service.dataVolumeId)) return true;
		return (await this.workloads.live(service.id)).length > 0;
	}

	private async apply(
		record: DatabaseRecord,
		pending: PendingPassword
	): Promise<{ outcome: DatabasePasswordOutcome; failure?: unknown }> {
		const { service, database } = record;
		const command = this.command(record, pending);
		let dispatched = false;
		try {
			if (command) {
				return {
					outcome: await this.rollout.whileIdle(service, (signal) => {
						dispatched = true;
						return this.run(service.id, service.appName, command, signal);
					}),
				};
			}
			await this.actions.reload(service.organizationId, service.id);
			return { outcome: await this.running(record, pending) };
		} catch (failure) {
			this.logger.warn(
				`Changing the password of ${database.engine} database ${service.id} failed: ${errorMessage(failure)}`
			);
			if (!command) {
				return { outcome: await this.running(record, pending), failure };
			}
			const outcome = dispatched
				? DatabasePasswordOutcome.UNKNOWN
				: DatabasePasswordOutcome.KEPT;
			return { outcome, failure };
		}
	}

	private async settle(
		organizationId: string,
		databaseId: string
	): Promise<void> {
		const record = await this.databases.require(
			this.entityManager.fork(),
			organizationId,
			databaseId
		);
		const pending = this.credentials.pending(record);
		if (!pending) return;
		const { service } = record;
		const command = this.command(record, pending);
		const outcome = await this.rollout.whileIdle(service, (signal) =>
			command
				? this.run(service.id, service.appName, command, signal)
				: this.running(record, pending)
		);
		await this.conclude(record, pending, outcome);
	}

	private command(
		record: DatabaseRecord,
		{ account, password }: PendingPassword
	): DatabaseCommand | null {
		const { database } = record;
		const { changePassword } = DATABASE_ENGINES[database.engine];
		return (
			changePassword?.({
				account,
				databaseUser: database.databaseUser,
				secrets: this.credentials.secrets(record),
				next: password,
			}) ?? null
		);
	}

	private async run(
		serviceId: string,
		container: string,
		{ command, env }: DatabaseCommand,
		signal: AbortSignal
	): Promise<DatabasePasswordOutcome> {
		const workload = await this.workloads.ready(serviceId);
		if (!workload) return DatabasePasswordOutcome.UNKNOWN;
		const { id } = await this.commands.run(workload.id, {
			container,
			command,
			env,
			timeoutSeconds: DATABASE_PASSWORD_COMMAND_SECONDS,
		});
		const job = await this.jobs.settle(id, {
			timeoutSeconds: DATABASE_PASSWORD_WAIT_SECONDS,
			abandonReason: DATABASE_PASSWORD_ABANDONED_REASON,
			signal,
		});
		const exitCode = job?.resultMetadata?.runCommand?.exitCode;
		return (
			(exitCode === undefined ? undefined : EXIT_OUTCOMES.get(exitCode)) ??
			DatabasePasswordOutcome.UNKNOWN
		);
	}

	private async running(
		record: DatabaseRecord,
		{ password }: PendingPassword
	): Promise<DatabasePasswordOutcome> {
		const { service, database } = record;
		const workload = await this.workloads.ready(service.id);
		const version = workload && (await this.workloads.restorable([workload]));
		if (!version) return DatabasePasswordOutcome.UNKNOWN;
		const secrets = this.credentials.secrets(record);
		const runsWith = (candidate: string) =>
			Object.entries(
				DATABASE_ENGINES[database.engine].runtime(
					database,
					{ ...secrets, password: candidate },
					tlsServed(record)
				).env
			).every(([key, value]) => version.env[key] === value);
		if (runsWith(password)) return DatabasePasswordOutcome.APPLIED;
		return runsWith(secrets.password)
			? DatabasePasswordOutcome.KEPT
			: DatabasePasswordOutcome.UNKNOWN;
	}

	private async conclude(
		{ service }: DatabaseRecord,
		{ account, password, envelope }: PendingPassword,
		outcome: DatabasePasswordOutcome
	): Promise<void> {
		if (outcome === DatabasePasswordOutcome.UNKNOWN) return;
		await this.entityManager.fork().transactional(async (manager) => {
			const record = await this.databases.require(
				manager,
				service.organizationId,
				service.id,
				LockMode.PESSIMISTIC_WRITE
			);
			if (record.database.encryptedPendingPassword !== envelope) return;
			if (outcome === DatabasePasswordOutcome.APPLIED) {
				this.credentials.store(record, account, password);
			}
			this.credentials.discardPending(record);
		});
	}
}
