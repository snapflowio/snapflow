/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder, sql } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
	UnprocessableEntityException,
} from '@nestjs/common';
import type { HumanPrincipal } from '../../common/types/platform-principal.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { tenantScopedRelationKey } from '../../infra/database/utils/composite-relation-key.util';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadSecretBinding } from '../../workload/entities/workload-secret-binding.entity';
import { WorkloadSecretBindingSet } from '../../workload/entities/workload-secret-binding-set.entity';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { WorkloadNotFoundException } from '../../workload/exceptions/workload-not-found.exception';
import {
	SECRET_LIMITS,
	SECRET_PROBLEM_CODE,
	SECRET_RESOURCE_VERSION_INITIAL,
} from '../constants/secret.constants';
import type {
	ReplaceSandboxSecretBindingsDto,
	SandboxSecretBindingSetDto,
	SecretBindingDto,
} from '../dto/secret.dto';
import { Secret } from '../entities/secret.entity';
import { SecretVersion } from '../entities/secret-version.entity';
import {
	usesManagedSecrets,
	workloadSecretEnvelope,
} from '../queries/secret-binding.query';

function secretVersionKey(secretId: string, version: number): string {
	return `${secretId}:${version}`;
}

function bindingSetDto(
	sandboxId: string,
	resourceVersion: number,
	bindings: readonly WorkloadSecretBinding[]
): SandboxSecretBindingSetDto {
	return {
		sandboxId,
		resourceVersion,
		bindings: bindings.map((binding) => ({
			name: binding.environmentName,
			secretId: binding.secretId,
			version: binding.secretVersion,
			secretVersionId: binding.secretVersionId,
		})),
	};
}

function assertVersionUsable(
	version: SecretVersion | undefined
): SecretVersion {
	if (!version) {
		throw new NotFoundException({
			code: SECRET_PROBLEM_CODE.VERSION_NOT_FOUND,
		});
	}
	if (version.revokedAt) {
		throw new UnprocessableEntityException({
			code: SECRET_PROBLEM_CODE.VERSION_REVOKED,
			message:
				'This version of the secret was revoked. Use the current version instead.',
		});
	}
	return version;
}

@Injectable()
export class SecretService {
	constructor(private readonly entityManager: EntityManager) {}

	async bindToSandbox(
		manager: EntityManager,
		organizationId: string,
		sandboxId: string,
		ordinaryEnvironment: Readonly<Record<string, string>>,
		bindings: readonly SecretBindingDto[] | undefined,
		principal: HumanPrincipal
	): Promise<void> {
		await this.ensureBindingSet(manager, organizationId, sandboxId);
		await this.createSandboxBindings(
			manager,
			organizationId,
			sandboxId,
			ordinaryEnvironment,
			bindings,
			principal
		);
	}

	hasManagedSecrets(workloadId: string): Promise<boolean> {
		return usesManagedSecrets(this.entityManager.fork(), workloadId);
	}

	async copySandboxBindings(
		manager: EntityManager,
		organizationId: string,
		sourceSandboxId: string,
		targetSandboxId: string,
		principal: HumanPrincipal
	): Promise<void> {
		await this.ensureBindingSet(manager, organizationId, targetSandboxId);
		const bindings = await manager.find(
			WorkloadSecretBinding,
			{
				organizationId,
				workloadId: tenantScopedRelationKey(sourceSandboxId, organizationId),
			},
			{ orderBy: { environmentName: 'ASC' } }
		);
		if (bindings.length === 0) return;

		const versions = await manager.find(SecretVersion, {
			id: { $in: bindings.map((binding) => binding.secretVersionId) },
			organizationId,
		});
		const versionById = new Map(
			versions.map((version) => [version.id, version])
		);
		const rows = bindings.map((binding) => {
			const candidate = versionById.get(binding.secretVersionId);
			const version = assertVersionUsable(
				candidate?.secretId === binding.secretId &&
					candidate.version === binding.secretVersion
					? candidate
					: undefined
			);
			return this.createBinding(
				targetSandboxId,
				organizationId,
				binding.environmentName,
				binding.secretId,
				version,
				principal
			);
		});
		manager.persist(rows);
	}

	async getSandboxBindings(
		organizationId: string,
		sandboxId: string
	): Promise<SandboxSecretBindingSetDto> {
		const bindingSet = await this.entityManager.findOne(
			WorkloadSecretBindingSet,
			{ organizationId, workloadId: sandboxId }
		);
		if (!bindingSet)
			throw new NotFoundException(
				apiError(
					SECRET_PROBLEM_CODE.BINDING_SET_NOT_FOUND,
					`Sandbox ${sandboxId} has no secret bindings. Check the sandbox ID; the sandbox may have been deleted.`
				)
			);
		const bindings = await this.entityManager.find(
			WorkloadSecretBinding,
			{
				organizationId,
				workloadId: tenantScopedRelationKey(sandboxId, organizationId),
			},
			{ orderBy: { environmentName: 'ASC' } }
		);
		return bindingSetDto(sandboxId, bindingSet.resourceVersion, bindings);
	}

	async replaceSandboxBindings(
		manager: EntityManager,
		organizationId: string,
		sandboxId: string,
		expectedVersion: number,
		input: ReplaceSandboxSecretBindingsDto,
		principal: HumanPrincipal
	): Promise<SandboxSecretBindingSetDto> {
		const sandbox = await manager.findOne(
			Workload,
			{ id: sandboxId, organizationId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!sandbox) throw new WorkloadNotFoundException(sandboxId);
		if (sandbox.state !== WorkloadState.STOPPED || sandbox.pending) {
			throw new ConflictException(
				apiError(
					SECRET_PROBLEM_CODE.BINDINGS_REQUIRE_STOPPED_SANDBOX,
					'Secret bindings can only be replaced while the sandbox is stopped. Stop the sandbox, then try again.'
				)
			);
		}
		const bindingSet = await manager.findOne(
			WorkloadSecretBindingSet,
			{ workloadId: sandboxId, organizationId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!bindingSet)
			throw new NotFoundException(
				apiError(
					SECRET_PROBLEM_CODE.BINDING_SET_NOT_FOUND,
					`Sandbox ${sandboxId} has no secret bindings. Check the sandbox ID; the sandbox may have been deleted.`
				)
			);
		if (bindingSet.resourceVersion !== expectedVersion) {
			throw new ConflictException({
				code: SECRET_PROBLEM_CODE.VERSION_CONFLICT,
				message: 'Secret bindings changed before this request was applied',
				currentVersion: bindingSet.resourceVersion,
			});
		}
		await manager.nativeDelete(WorkloadSecretBinding, {
			organizationId,
			workloadId: tenantScopedRelationKey(sandboxId, organizationId),
		});
		const bindings = await this.createSandboxBindings(
			manager,
			organizationId,
			sandboxId,
			sandbox.env ?? {},
			input.bindings,
			principal
		);
		if (
			bindings.length > 0 ||
			(await workloadSecretEnvelope(manager, sandboxId)) === null
		) {
			await manager.nativeUpdate(
				Sandbox,
				{ id: sandboxId, organizationId },
				{ usesSecrets: bindings.length > 0 }
			);
		}
		bindingSet.resourceVersion += 1;
		bindings.sort((left, right) =>
			left.environmentName.localeCompare(right.environmentName)
		);
		return bindingSetDto(sandboxId, bindingSet.resourceVersion, bindings);
	}

	private async createSandboxBindings(
		manager: EntityManager,
		organizationId: string,
		sandboxId: string,
		ordinaryEnvironment: Readonly<Record<string, string>>,
		bindings: readonly SecretBindingDto[] | undefined,
		principal: HumanPrincipal
	): Promise<WorkloadSecretBinding[]> {
		if (!bindings?.length) return [];
		this.assertBindingNames(ordinaryEnvironment, bindings);
		const secrets = await manager.find(
			Secret,
			{
				id: { $in: [...new Set(bindings.map((binding) => binding.secretId))] },
				organizationId,
			},
			{ lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: QueryOrder.ASC } }
		);
		const secretById = new Map(secrets.map((secret) => [secret.id, secret]));
		const requests = bindings.map((binding) => {
			const secret = secretById.get(binding.secretId);
			if (!secret) {
				throw new NotFoundException({ code: SECRET_PROBLEM_CODE.NOT_FOUND });
			}
			return {
				binding,
				secret,
				versionNumber: binding.version ?? secret.currentVersion,
			};
		});
		const versions = await manager.find(
			SecretVersion,
			{
				organizationId,
				$or: requests.map(({ secret, versionNumber }) => ({
					secretId: tenantScopedRelationKey(secret.id, organizationId),
					version: versionNumber,
				})),
			},
			{ lockMode: LockMode.PESSIMISTIC_READ }
		);
		const versionByKey = new Map(
			versions.map((version) => [
				secretVersionKey(version.secretId, version.version),
				version,
			])
		);
		const rows = requests.map(({ binding, secret, versionNumber }) =>
			this.createBinding(
				sandboxId,
				organizationId,
				binding.name,
				secret.id,
				assertVersionUsable(
					versionByKey.get(secretVersionKey(secret.id, versionNumber))
				),
				principal
			)
		);
		manager.persist(rows);
		return rows;
	}

	private assertBindingNames(
		ordinaryEnvironment: Readonly<Record<string, string>>,
		bindings: readonly SecretBindingDto[]
	): void {
		if (bindings.length > SECRET_LIMITS.BINDINGS_PER_WORKLOAD) {
			throw new UnprocessableEntityException(
				apiError(
					SECRET_PROBLEM_CODE.TOO_MANY_BINDINGS,
					`A workload can have at most ${SECRET_LIMITS.BINDINGS_PER_WORKLOAD} secret bindings. Remove some bindings and try again.`
				)
			);
		}
		const names = new Set<string>();
		for (const binding of bindings) {
			if (
				names.has(binding.name) ||
				Object.hasOwn(ordinaryEnvironment, binding.name)
			) {
				throw new UnprocessableEntityException({
					code: SECRET_PROBLEM_CODE.DUPLICATE_ENVIRONMENT_NAME,
					message: `Environment name ${binding.name} is duplicated`,
				});
			}
			names.add(binding.name);
		}
	}

	private async ensureBindingSet(
		manager: EntityManager,
		organizationId: string,
		sandboxId: string
	): Promise<void> {
		await manager
			.createQueryBuilder(WorkloadSecretBindingSet)
			.insert({
				workloadId: sandboxId,
				organizationId,
				resourceVersion: SECRET_RESOURCE_VERSION_INITIAL,
				updatedAt: sql.now(),
			})
			.onConflict(['workloadId'])
			.ignore()
			.execute();
	}

	private createBinding(
		sandboxId: string,
		organizationId: string,
		environmentName: string,
		secretId: string,
		version: SecretVersion,
		principal: HumanPrincipal
	): WorkloadSecretBinding {
		const binding = new WorkloadSecretBinding();
		binding.id = randomUUID();
		binding.workloadId = sandboxId;
		binding.organizationId = organizationId;
		binding.environmentName = environmentName;
		binding.secretId = secretId;
		binding.secretVersion = version.version;
		binding.secretVersionId = version.id;
		binding.createdByPrincipalType = principal.type;
		binding.createdByPrincipalId = principal.id;
		return binding;
	}
}
