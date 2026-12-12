/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { setTimeout as sleep } from 'node:timers/promises';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { millisecondsBetween } from '../../common/utils/time.util';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import { PersonalOrganizationService } from '../../organization/services/personal-organization.service';
import { MachineSchedulingService } from '../../placement/services/machine-scheduling.service';
import { trustedPlatformPlacement } from '../../placement/utils/sandbox-placement.util';
import { UserService } from '../../user/services/user.service';
import type { CreateSnapshotDto } from '../dto/create-snapshot.dto';
import type { Snapshot } from '../entities/snapshot.entity';
import { SnapshotState } from '../enums/snapshot-state.enum';
import { SnapshotLifecycleManager } from '../managers/snapshot-lifecycle.manager';
import { lastInspectFailure } from '../queries/snapshot-import-failure.query';
import {
	RECHECK_OUTCOME,
	type RecheckOutcome,
} from '../utils/backoff-recheck-loop.util';
import { SnapshotCreationService } from './creation/snapshot-creation.service';
import { SnapshotService } from './snapshot.service';
import { SnapshotStateService } from './snapshot-state.service';

const CAPACITY_POLL_INTERVAL_MILLISECONDS = 1_000;
const CAPACITY_LOG_INTERVAL_ATTEMPTS = 30;
const MISSING_IMAGE_RETRY_INTERVAL_HOURS = 6;
const MISSING_IMAGE_RETRY_INTERVAL_MILLISECONDS =
	MISSING_IMAGE_RETRY_INTERVAL_HOURS * MILLISECONDS_PER_HOUR;
const IMPORTING_STATES: ReadonlySet<SnapshotState> = new Set([
	SnapshotState.PENDING,
	SnapshotState.PULLING,
]);

export interface PlatformSnapshotImport {
	readonly label: string;
	readonly name: string;
	readonly imageName: string;
	readonly resources?: Pick<CreateSnapshotDto, 'cpu' | 'memory' | 'disk'>;
}

@Injectable()
export class PlatformSnapshotImportService {
	private readonly logger = new Logger(PlatformSnapshotImportService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly users: UserService,
		private readonly personalOrganizations: PersonalOrganizationService,
		private readonly snapshots: SnapshotService,
		private readonly snapshotCreation: SnapshotCreationService,
		private readonly snapshotStates: SnapshotStateService,
		private readonly lifecycle: SnapshotLifecycleManager,
		private readonly machineScheduling: MachineSchedulingService
	) {}

	async ownerOrganizationId(label: string): Promise<string | null> {
		const administrator = await this.users.findOldestAdministrator();
		if (!administrator) {
			this.logger.warn(
				`No administrator exists yet; run create-admin to import the ${label}`
			);
			return null;
		}
		return (await this.personalOrganizations.ensure(administrator.id)).id;
	}

	async ensure(
		ownerOrganizationId: string,
		request: PlatformSnapshotImport,
		signal: AbortSignal
	): Promise<RecheckOutcome> {
		const existing = await this.find(request.name, ownerOrganizationId);
		if (existing?.state === SnapshotState.ACTIVE) {
			return RECHECK_OUTCOME.SETTLED;
		}
		if (existing?.state === SnapshotState.ERROR) {
			if (await this.retryDue(existing)) {
				await this.retry(request.label, existing);
			}
			return RECHECK_OUTCOME.BACKING_OFF;
		}
		if (existing) {
			return IMPORTING_STATES.has(existing.state)
				? RECHECK_OUTCOME.WAITING
				: RECHECK_OUTCOME.IDLE;
		}

		await this.waitForCapacity(request.label, signal);
		this.logger.log(`Importing the ${request.label} ${request.name}`);
		await this.snapshotCreation.createFromPull(
			ownerOrganizationId,
			{
				...request.resources,
				name: request.name,
				imageName: request.imageName,
			},
			true
		);
		return RECHECK_OUTCOME.WAITING;
	}

	private async retryDue(snapshot: Snapshot): Promise<boolean> {
		const failure = await lastInspectFailure(this.entityManager, snapshot.id);
		const imageMissing =
			failure?.errorCode === JobErrorCode.IMAGE_UNAVAILABLE &&
			!failure.retryable;
		return (
			!imageMissing ||
			millisecondsBetween(snapshot.updatedAt, new Date()) >=
				MISSING_IMAGE_RETRY_INTERVAL_MILLISECONDS
		);
	}

	private async retry(label: string, snapshot: Snapshot): Promise<void> {
		this.logger.warn(
			`The ${label} ${snapshot.name} failed to import (${snapshot.errorReason ?? 'no reason recorded'}); retrying`
		);
		await this.snapshotStates.retryFailedSnapshot(snapshot);
		await this.lifecycle.syncSnapshotState(snapshot.id);
	}

	private async find(
		name: string,
		organizationId: string
	): Promise<Snapshot | null> {
		try {
			return await this.snapshots.getSnapshotByName(name, organizationId);
		} catch (error) {
			if (error instanceof NotFoundException) return null;
			throw error;
		}
	}

	private async waitForCapacity(
		label: string,
		signal: AbortSignal
	): Promise<void> {
		let attempt = 0;
		while (!signal.aborted) {
			const machine = await this.machineScheduling.findBestMachine({
				customerOrganizationId: null,
				placement: trustedPlatformPlacement(),
				gpu: 0,
				gpuType: null,
			});
			if (machine) return;
			attempt += 1;
			if (attempt % CAPACITY_LOG_INTERVAL_ATTEMPTS === 0) {
				this.logger.warn(
					`No enrolled machine capacity is ready; the ${label} is waiting`
				);
			}
			await sleep(CAPACITY_POLL_INTERVAL_MILLISECONDS, undefined, { signal });
		}
		signal.throwIfAborted();
	}
}
