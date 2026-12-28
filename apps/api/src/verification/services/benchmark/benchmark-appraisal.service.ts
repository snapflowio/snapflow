/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { errorMessage } from '../../../common/utils/error/error.util';
import { keysetRows } from '../../../common/utils/pagination/keyset-pages.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { MachineCheck } from '../../../machine/constants/machine-check.constants';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineCheckFailedEvent } from '../../../machine/events/machine-check-failed.event';
import { Job } from '../../../machine-job/entities/job.entity';
import { JobStatus } from '../../../machine-job/enums/job-status.enum';
import { MachineMarketplaceService } from '../../../marketplace/services/machine-marketplace.service';
import { PriceCardService } from '../../../marketplace/services/price-card.service';
import { enqueueMachineCheckFailed } from '../../../notification/utils/notice-outbox.util';
import {
	BENCHMARK_PARAMETERS,
	BENCHMARK_POLICY,
} from '../../constants/benchmark-policy.constants';
import { VerificationEvents } from '../../constants/verification-events.constants';
import { MachineBenchmark } from '../../entities/machine-benchmark.entity';
import { BenchmarkDeferralReason } from '../../enums/benchmark-deferral-reason.enum';
import {
	BENCHMARK_FAILURE,
	type BenchmarkFailure,
} from '../../enums/benchmark-failure-code.enum';
import { BenchmarkState } from '../../enums/benchmark-state.enum';
import { VerificationReviewKind } from '../../enums/verification-review-kind.enum';
import { BenchmarkPassedEvent } from '../../events/benchmark-passed.event';
import { settledBenchmarks } from '../../queries/benchmark-appraisal.query';
import type { BenchmarkImageTrust } from '../../types/benchmark.types';
import {
	appraiseBenchmarkResult,
	type BenchmarkAppraisal,
	type BenchmarkAppraisalInput,
} from '../../utils/benchmark/benchmark-appraisal.util';
import { hasIntegrityFailure } from '../../utils/benchmark/benchmark-integrity.util';
import {
	benchmarkValidUntil,
	deferBenchmark,
	failureDeferralReason,
	jobDeferralReason,
} from '../../utils/benchmark/benchmark-outcome.util';
import { FingerprintService } from '../fingerprint.service';
import { SpeedtestReceiptService } from '../speedtest/speedtest-receipt.service';
import { SpeedtestTokenService } from '../speedtest/speedtest-token.service';
import { VerificationReviewService } from '../verification-review.service';
import { BenchmarkReleaseService } from './benchmark-release.service';

@Injectable()
export class BenchmarkAppraisalService {
	private readonly logger = new Logger(BenchmarkAppraisalService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machines: MachineMarketplaceService,
		private readonly priceCards: PriceCardService,
		private readonly fingerprints: FingerprintService,
		private readonly speedtests: SpeedtestReceiptService,
		private readonly speedtestTokens: SpeedtestTokenService,
		private readonly reviews: VerificationReviewService,
		private readonly benchmarkReleases: BenchmarkReleaseService,
		private readonly events: EventEmitter2
	) {}

	async appraiseSettled(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const failures: Error[] = [];
			for await (const { id } of keysetRows({
				limit: BENCHMARK_POLICY.APPRAISAL_BATCH_SIZE,
				load: (after: string | null, limit) =>
					settledBenchmarks(this.entityManager, after, limit),
				keyOf: (benchmark) => benchmark.id,
			})) {
				try {
					await this.appraise(id);
				} catch (error) {
					failures.push(
						new Error(
							`Benchmark ${id} could not be appraised: ${errorMessage(error)}`,
							{ cause: error }
						)
					);
				}
			}
			if (failures.length > 0) {
				throw new AggregateError(
					failures,
					`Appraising ${failures.length} benchmarks failed`
				);
			}
		});
	}

	async appraise(benchmarkId: string): Promise<void> {
		const imageTrust = await this.benchmarkImageTrust(benchmarkId);
		const settled = await this.entityManager.transactional(async (manager) => {
			const benchmark = await manager.findOne(
				MachineBenchmark,
				{ id: benchmarkId, state: BenchmarkState.PENDING },
				{ lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE }
			);
			if (!benchmark) return null;
			const now = await databaseNow(manager);
			const job = benchmark.jobId
				? await manager.findOne(Job, { id: benchmark.jobId })
				: null;
			if (!job?.completedAt) {
				if (benchmark.challengeExpiresAt <= now) {
					deferBenchmark(
						benchmark,
						BenchmarkDeferralReason.CHALLENGE_EXPIRED,
						now
					);
					await manager.flush();
				}
				return benchmark;
			}
			benchmark.evidenceDigest = job.resultDigest;
			const deferral = jobDeferralReason(job);
			if (deferral) {
				deferBenchmark(benchmark, deferral, job.completedAt);
				await manager.flush();
				return benchmark;
			}
			if (job.status !== JobStatus.COMPLETED) {
				benchmark.completedAt = job.completedAt;
				await this.fail(manager, benchmark, [BENCHMARK_FAILURE.JOB_FAILED]);
				return benchmark;
			}
			if (!imageTrust) return benchmark;
			benchmark.completedAt = job.completedAt;
			await this.settle(manager, benchmark, job, job.completedAt, imageTrust);
			return benchmark;
		});
		if (settled?.state === BenchmarkState.PASSED) {
			await this.events.emitAsync(
				VerificationEvents.BENCHMARK_PASSED,
				new BenchmarkPassedEvent(settled.machineId)
			);
		}
	}

	private async benchmarkImageTrust(
		benchmarkId: string
	): Promise<BenchmarkImageTrust | null> {
		const benchmark = await this.entityManager.findOne(
			MachineBenchmark,
			{ id: benchmarkId, state: BenchmarkState.PENDING },
			{ fields: ['machineId', 'jobId'], disableIdentityMap: true }
		);
		const job = benchmark?.jobId
			? await this.entityManager.findOne(
					Job,
					{ id: benchmark.jobId, status: JobStatus.COMPLETED },
					{ fields: ['id'], disableIdentityMap: true }
				)
			: null;
		if (!benchmark || !job) return null;
		const machine = await this.entityManager.findOne(
			Machine,
			{ id: benchmark.machineId },
			{ fields: ['runtimeCapabilities'], disableIdentityMap: true }
		);
		return this.benchmarkReleases.trustedBenchmarkImage(
			machine?.runtimeCapabilities ?? null
		);
	}

	private async settle(
		manager: EntityManager,
		benchmark: MachineBenchmark,
		job: Job,
		completedAt: Date,
		trustedBenchmarkImage: BenchmarkImageTrust
	): Promise<void> {
		const result = job.resultMetadata?.benchmarkMachine;
		if (!result) {
			await this.fail(manager, benchmark, [BENCHMARK_FAILURE.MALFORMED_RESULT]);
			return;
		}
		benchmark.measurements = result.measurements;
		const machine = await manager.findOneOrFail(Machine, {
			id: benchmark.machineId,
		});
		const appraisal = this.appraisal({
			benchmark,
			job,
			machine,
			machineInventoryDigest: machine.inventoryDigest,
			speedtestTokens: this.speedtestTokens.candidates({
				id: benchmark.id,
				expiresAt: benchmark.challengeExpiresAt,
			}),
			result,
			trustedBenchmarkImage,
			edgeKeys: await this.speedtests.edgeKeys(manager),
			parameters: BENCHMARK_PARAMETERS,
		});
		if (!appraisal.passed) {
			const deferral = failureDeferralReason(appraisal.failures);
			if (deferral) {
				benchmark.failureReasons = [...appraisal.failures];
				deferBenchmark(benchmark, deferral, completedAt);
				await manager.flush();
				return;
			}
			await this.fail(manager, benchmark, appraisal.failures);
			return;
		}
		benchmark.state = BenchmarkState.PASSED;
		benchmark.failureReasons = [];
		benchmark.validUntil = benchmarkValidUntil(completedAt);
		await manager.flush();
		await this.machines.applyMeasurements(
			manager,
			benchmark.machineId,
			appraisal.measurements,
			appraisal.inventory
		);
		await this.priceCards.refreshCapacity(manager, benchmark.machineId);
		await this.fingerprints.record(
			manager,
			benchmark.machineId,
			appraisal.fingerprints,
			benchmark.id
		);
	}

	private appraisal(input: BenchmarkAppraisalInput): BenchmarkAppraisal {
		try {
			return appraiseBenchmarkResult(input);
		} catch (error) {
			this.logger.error(
				`The result of benchmark ${input.benchmark.id} could not be checked`,
				error
			);
			return { passed: false, failures: [BENCHMARK_FAILURE.MALFORMED_RESULT] };
		}
	}

	private async fail(
		manager: EntityManager,
		benchmark: MachineBenchmark,
		failures: readonly BenchmarkFailure[]
	): Promise<void> {
		benchmark.state = BenchmarkState.FAILED;
		benchmark.failureReasons = [...failures];
		const previouslyPassed = await manager.count(MachineBenchmark, {
			machineId: benchmark.machineId,
			state: BenchmarkState.PASSED,
		});
		if (previouslyPassed > 0 && hasIntegrityFailure(failures)) {
			await this.reviews.open(
				manager,
				benchmark.machineId,
				VerificationReviewKind.BENCHMARK_REGRESSION,
				benchmark.id
			);
		}
		await manager.flush();
		await this.noticeFailure(manager, benchmark, failures);
	}

	private async noticeFailure(
		manager: EntityManager,
		benchmark: MachineBenchmark,
		failures: readonly BenchmarkFailure[]
	): Promise<void> {
		const machine = await manager.findOne(
			Machine,
			{ id: benchmark.machineId },
			{ fields: ['organizationId'] }
		);
		if (!machine?.organizationId || !benchmark.completedAt) return;
		await enqueueMachineCheckFailed(
			manager,
			new MachineCheckFailedEvent(
				machine.organizationId,
				benchmark.machineId,
				MachineCheck.BENCHMARK,
				failures,
				benchmark.completedAt
			)
		);
	}
}
