/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { ControlWakeModule } from '../infra/control-wake/control-wake.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineJobModule } from '../machine-job/machine-job.module';
import { MarketplaceModule } from '../marketplace/marketplace.module';
import { NetworkingModule } from '../networking/networking.module';
import { SettingsModule } from '../settings/settings.module';
import { SettlementModule } from '../settlement/settlement.module';
import { WorkloadModule } from '../workload/workload.module';
import { AdminVerificationController } from './controllers/admin-verification.controller';
import { EdgeSpeedtestController } from './controllers/edge-speedtest.controller';
import { HostVerificationController } from './controllers/host-verification.controller';
import { BannedHardware } from './entities/banned-hardware.entity';
import { MachineBenchmark } from './entities/machine-benchmark.entity';
import { MachineFingerprintComponent } from './entities/machine-fingerprint-component.entity';
import { MachineSpotCheck } from './entities/machine-spot-check.entity';
import { VerificationReview } from './entities/verification-review.entity';
import { BannedHardwareService } from './services/banned-hardware.service';
import { BenchmarkAppraisalService } from './services/benchmark/benchmark-appraisal.service';
import { BenchmarkReleaseService } from './services/benchmark/benchmark-release.service';
import { MachineBenchmarkService } from './services/benchmark/machine-benchmark.service';
import { FingerprintService } from './services/fingerprint.service';
import { HostVerificationReviewService } from './services/host-verification-review.service';
import { MachineTierService } from './services/machine-tier.service';
import { SpeedtestReceiptService } from './services/speedtest/speedtest-receipt.service';
import { SpeedtestTokenService } from './services/speedtest/speedtest-token.service';
import { SpotCheckCanaryService } from './services/spot-check/spot-check-canary.service';
import { SpotCheckCompletionService } from './services/spot-check/spot-check-completion.service';
import { SpotCheckExecutorService } from './services/spot-check/spot-check-executor.service';
import { SpotCheckFailureService } from './services/spot-check/spot-check-failure.service';
import { SpotCheckLaunchService } from './services/spot-check/spot-check-launch.service';
import { SpotCheckRunService } from './services/spot-check/spot-check-run.service';
import { SpotCheckSchedulerService } from './services/spot-check/spot-check-scheduler.service';
import { SpotCheckToolboxService } from './services/spot-check/spot-check-toolbox.service';
import { VerificationReviewService } from './services/verification-review.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			BannedHardware,
			MachineBenchmark,
			MachineFingerprintComponent,
			MachineSpotCheck,
			VerificationReview,
		]),
		BillingModule,
		ControlWakeModule,
		EncryptionModule,
		MachineJobModule,
		MarketplaceModule,
		NetworkingModule,
		RedisConnectionModule,
		WorkloadModule,
		SettingsModule,
		SettlementModule,
	],
	controllers: [
		AdminVerificationController,
		EdgeSpeedtestController,
		HostVerificationController,
	],
	providers: [
		BannedHardwareService,
		BenchmarkAppraisalService,
		BenchmarkReleaseService,
		FingerprintService,
		HostVerificationReviewService,
		MachineBenchmarkService,
		MachineTierService,
		SpeedtestReceiptService,
		SpeedtestTokenService,
		SpotCheckCanaryService,
		SpotCheckCompletionService,
		SpotCheckLaunchService,
		SpotCheckRunService,
		SpotCheckExecutorService,
		SpotCheckFailureService,
		SpotCheckSchedulerService,
		SpotCheckToolboxService,
		VerificationReviewService,
	],
	exports: [
		MachineBenchmarkService,
		MachineTierService,
		BenchmarkAppraisalService,
		SpotCheckExecutorService,
		SpotCheckSchedulerService,
	],
})
export class VerificationModule {}
