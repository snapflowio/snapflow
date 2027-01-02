/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes } from 'node:crypto';
import { LockMode, QueryOrder, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { addMinutes } from '../../../common/utils/time.util';
import type { ResourceShape } from '../../../common/values/resource-shape.value';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { MACHINE_HOST_SETTINGS_WAKE_TOPIC } from '../../../machine/constants/machine-host-settings.constants';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { UNFINISHED_JOB_STATUSES } from '../../../machine-job/constants/job-execution.constants';
import { Job } from '../../../machine-job/entities/job.entity';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../../machine-job/enums/resource-type.enum';
import { JobService } from '../../../machine-job/services/job.service';
import {
	AUTOMATIC_BENCHMARK_TRIGGERS,
	BENCHMARK_BLOCKER_DEFERRAL,
	BENCHMARK_POLICY,
	BENCHMARK_PROTOCOL,
	HOST_PRESENT_BENCHMARK_TRIGGERS,
} from '../../constants/benchmark-policy.constants';
import { MachineBenchmark } from '../../entities/machine-benchmark.entity';
import { BenchmarkBlocker } from '../../enums/benchmark-blocker.enum';
import { BenchmarkDeferralReason } from '../../enums/benchmark-deferral-reason.enum';
import { BenchmarkState } from '../../enums/benchmark-state.enum';
import { BenchmarkTrigger } from '../../enums/benchmark-trigger.enum';
import { renewableBenchmark } from '../../queries/benchmark-renewal.query';
import { benchmarkRunning } from '../../queries/benchmark-running.query';
import {
	findMachinesDueForBenchmark,
	machineComputeIdle,
} from '../../queries/verification.query';
import {
	type BenchmarkBlock,
	benchmarkBlock,
	benchmarkCooldownBlock,
	benchmarkCooldownStart,
} from '../../utils/benchmark/benchmark-block.util';
import { registrationChallenge } from '../../utils/benchmark/benchmark-challenge.util';
import {
	benchmarkCurrent,
	benchmarkRenewalDueSince,
	benchmarkRenewalHorizon,
	benchmarkValidUntil,
	deferBenchmark,
} from '../../utils/benchmark/benchmark-outcome.util';
import { benchmarkShape } from '../../utils/benchmark/benchmark-shape.util';
import { SpeedtestReceiptService } from '../speedtest/speedtest-receipt.service';
import { SpeedtestTokenService } from '../speedtest/speedtest-token.service';

type BenchmarkReadiness =
	| BenchmarkBlock
	| { blocker: null; shape: ResourceShape; speedtestUrl: string };

@Injectable()
export class MachineBenchmarkService {
	private readonly logger = new Logger(MachineBenchmarkService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobs: JobService,
		private readonly wakes: ControlWakeService,
		private readonly speedtests: SpeedtestReceiptService,
		private readonly speedtestTokens: SpeedtestTokenService
	) {}

	async issueDue(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const now = await databaseNow(this.entityManager);
			const due = await findMachinesDueForBenchmark(this.entityManager, {
				now,
				renewalHorizon: benchmarkRenewalHorizon(now),
				measuredBefore: benchmarkRenewalDueSince(now),
				limit: BENCHMARK_POLICY.ISSUE_BATCH_SIZE,
			});
			for (const { machineId, trigger } of due) {
				try {
					await this.issue(machineId, trigger);
				} catch (error) {
					this.logger.warn(
						`Could not issue a benchmark to machine ${machineId}`,
						error
					);
				}
			}
		});
	}

	async issue(
		machineId: string,
		trigger: BenchmarkTrigger
	): Promise<MachineBenchmark> {
		return this.entityManager.transactional((manager) =>
			this.create(manager, machineId, trigger)
		);
	}

	async block(
		manager: EntityManager,
		machine: Machine
	): Promise<BenchmarkBlock | null> {
		const readiness = await this.readiness(
			manager,
			machine,
			BenchmarkTrigger.HOST_REQUEST
		);
		return readiness.blocker ? readiness : null;
	}

	private async create(
		manager: EntityManager,
		machineId: string,
		trigger: BenchmarkTrigger
	): Promise<MachineBenchmark> {
		const machine = await manager.findOneOrFail(
			Machine,
			{ id: machineId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const readiness = await this.readiness(manager, machine, trigger);
		if (readiness.blocker) {
			const deferral = AUTOMATIC_BENCHMARK_TRIGGERS.has(trigger)
				? BENCHMARK_BLOCKER_DEFERRAL[readiness.blocker]
				: undefined;
			if (!deferral) {
				throw new ConflictException({
					code: readiness.blocker,
					message: readiness.message,
				});
			}
			return this.defer(manager, machine, trigger, deferral);
		}
		const benchmark = await this.draft(
			manager,
			machine,
			trigger,
			readiness.shape,
			await this.latest(manager, machineId)
		);
		manager.persist(benchmark);
		await manager.flush();
		const job = await this.jobs.createJob(
			manager,
			JobType.BENCHMARK_MACHINE,
			machineId,
			ResourceType.MACHINE,
			machineId,
			registrationChallenge(
				benchmark,
				readiness.speedtestUrl,
				this.speedtestTokens.mint({
					id: benchmark.id,
					expiresAt: benchmark.challengeExpiresAt,
				})
			)
		);
		benchmark.jobId = job.id;
		await manager.flush();
		this.wakes.notifyAfterCommit(manager, MACHINE_HOST_SETTINGS_WAKE_TOPIC, [
			machineId,
		]);
		return benchmark;
	}

	private async defer(
		manager: EntityManager,
		machine: Machine,
		trigger: BenchmarkTrigger,
		reason: BenchmarkDeferralReason
	): Promise<MachineBenchmark> {
		const latest = await this.latest(manager, machine.id);
		if (reason === BenchmarkDeferralReason.MACHINE_BUSY) {
			const measured = await renewableBenchmark(manager, machine);
			if (measured) {
				await this.extendValidity(manager, measured);
				if (latest?.id === measured.id) return measured;
			}
		}
		const benchmark = await this.draft(
			manager,
			machine,
			trigger,
			benchmarkShape(machine),
			latest,
			latest?.state === BenchmarkState.DEFERRED && latest.jobId === null
				? latest
				: new MachineBenchmark()
		);
		deferBenchmark(benchmark, reason, benchmark.issuedAt);
		manager.persist(benchmark);
		await manager.flush();
		return benchmark;
	}

	private async extendValidity(
		manager: EntityManager,
		benchmark: MachineBenchmark
	): Promise<void> {
		const now = await databaseNow(manager);
		if (benchmarkCurrent(benchmark.validUntil, benchmarkRenewalHorizon(now))) {
			return;
		}
		benchmark.validUntil = benchmarkValidUntil(now);
		await manager.flush();
		this.logger.log(
			`Extended benchmark ${benchmark.id} of busy machine ${benchmark.machineId} until ${benchmark.validUntil.toISOString()}`
		);
	}

	private async draft(
		manager: EntityManager,
		machine: Machine,
		trigger: BenchmarkTrigger,
		shape: ResourceShape,
		latest: MachineBenchmark | null,
		benchmark = new MachineBenchmark()
	): Promise<MachineBenchmark> {
		const now = await databaseNow(manager);
		const columns = shape.toColumns();
		benchmark.attempt =
			trigger === BenchmarkTrigger.RETRY &&
			latest?.state === BenchmarkState.DEFERRED
				? latest.attempt + 1
				: 1;
		benchmark.machineId = machine.id;
		benchmark.trigger = trigger;
		benchmark.nonce = randomBytes(BENCHMARK_PROTOCOL.NONCE_BYTES).toString(
			'hex'
		);
		benchmark.inventoryDigest = machine.inventoryDigest;
		benchmark.release = machine.appVersion;
		benchmark.cpu = columns.cpu;
		benchmark.memoryGib = columns.memoryGib;
		benchmark.diskGib = columns.diskGib;
		benchmark.gpu = columns.gpu;
		benchmark.issuedAt = now;
		benchmark.challengeExpiresAt = addMinutes(
			now,
			BENCHMARK_POLICY.CHALLENGE_TTL_MINUTES
		);
		return benchmark;
	}

	private latest(
		manager: EntityManager,
		machineId: string
	): Promise<MachineBenchmark | null> {
		return manager.findOne(
			MachineBenchmark,
			{ machineId },
			{ orderBy: { issuedAt: QueryOrder.DESC } }
		);
	}

	private async readiness(
		manager: EntityManager,
		machine: Machine,
		trigger: BenchmarkTrigger
	): Promise<BenchmarkReadiness> {
		if (machine.state !== MachineState.READY) {
			return benchmarkBlock(BenchmarkBlocker.MACHINE_NOT_READY);
		}
		if (!machine.identityKeyId) {
			return benchmarkBlock(BenchmarkBlocker.MACHINE_KEY_MISSING);
		}
		const now = await databaseNow(manager);
		const [running, recent, idle, qualifications] = await Promise.all([
			benchmarkRunning(manager, machine.id),
			trigger === BenchmarkTrigger.HOST_REQUEST
				? manager.findOne(
						MachineBenchmark,
						{
							machineId: machine.id,
							state: { $in: [BenchmarkState.PASSED, BenchmarkState.FAILED] },
							completedAt: { $gt: benchmarkCooldownStart(now) },
						},
						{ orderBy: { completedAt: QueryOrder.DESC } }
					)
				: null,
			machineComputeIdle(manager, machine.id),
			manager.count(Job, {
				machineId: machine.id,
				type: JobType.QUALIFY_MACHINE,
				status: { $in: UNFINISHED_JOB_STATUSES },
			}),
		]);
		if (running) {
			return benchmarkBlock(BenchmarkBlocker.BENCHMARK_PENDING);
		}
		if (recent?.completedAt) {
			return benchmarkCooldownBlock(recent.completedAt, now);
		}
		if (!idle || qualifications > 0) {
			return benchmarkBlock(BenchmarkBlocker.MACHINE_BUSY);
		}
		const shape = benchmarkShape(machine);
		if (machine.gpuOffered && shape.gpu === 0) {
			return benchmarkBlock(BenchmarkBlocker.GPU_UNAVAILABLE);
		}
		if (
			shape.gpu > machine.usableGpuCount &&
			!HOST_PRESENT_BENCHMARK_TRIGGERS.has(trigger)
		) {
			return benchmarkBlock(BenchmarkBlocker.MACHINE_BUSY);
		}
		if (shape.diskGiB === 0) {
			return benchmarkBlock(BenchmarkBlocker.DISK_UNAVAILABLE);
		}
		const speedtestUrl = await this.speedtests.endpoint(manager, machine.id);
		if (!speedtestUrl) {
			return benchmarkBlock(BenchmarkBlocker.SPEEDTEST_UNAVAILABLE);
		}
		return { blocker: null, shape, speedtestUrl };
	}
}
