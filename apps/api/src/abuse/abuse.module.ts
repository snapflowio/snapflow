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
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../infra/email/email.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineModule } from '../machine/machine.module';
import { NetworkingModule } from '../networking/networking.module';
import { OrganizationModule } from '../organization/organization.module';
import { SettingsModule } from '../settings/settings.module';
import { WorkloadConnectionRecord } from '../workload/entities/workload-connection-record.entity';
import { WorkloadModule } from '../workload/workload.module';
import { AbuseAppealController } from './controllers/abuse-appeal.controller';
import { AbuseReportController } from './controllers/abuse-report.controller';
import { AdminAbuseAppealController } from './controllers/admin-abuse-appeal.controller';
import { AdminAbuseCaseController } from './controllers/admin-abuse-case.controller';
import { AdminAbuseReportController } from './controllers/admin-abuse-report.controller';
import { HostIspComplaintController } from './controllers/host-isp-complaint.controller';
import { MachineAbuseReportController } from './controllers/machine-abuse-report.controller';
import { SignedInAbuseReportController } from './controllers/signed-in-abuse-report.controller';
import { AbuseAppeal } from './entities/abuse-appeal.entity';
import { AbuseCase } from './entities/abuse-case.entity';
import { AbuseCaseActionRecord } from './entities/abuse-case-action.entity';
import { AbuseEvidence } from './entities/abuse-evidence.entity';
import { AbuseHostname } from './entities/abuse-hostname.entity';
import { AbuseReport } from './entities/abuse-report.entity';
import { MachineConnectionCoverage } from './entities/machine-connection-coverage.entity';
import { MachinePublicAddress } from './entities/machine-public-address.entity';
import { AbuseNewWorkloadListener } from './managers/abuse-new-workload.listener';
import { AbuseAppealService } from './services/abuse-appeal.service';
import { AbuseCaseService } from './services/abuse-case.service';
import { AbuseCaseActionService } from './services/abuse-case-action.service';
import { AbuseCaseReviewService } from './services/abuse-case-review.service';
import { AbuseCounterNoticeService } from './services/abuse-counter-notice.service';
import { AbuseEnforcementService } from './services/abuse-enforcement.service';
import { AbuseEvidenceService } from './services/abuse-evidence.service';
import { AbuseIntakeService } from './services/abuse-intake.service';
import { AbuseLadderService } from './services/abuse-ladder.service';
import { AbuseListedReportService } from './services/abuse-listed-report.service';
import { AbuseReportService } from './services/abuse-report.service';
import { AbuseReportReviewService } from './services/abuse-report-review.service';
import { AbuseThreatListService } from './services/abuse-threat-list.service';
import { IspComplaintService } from './services/isp-complaint.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			AbuseAppeal,
			AbuseCase,
			AbuseCaseActionRecord,
			AbuseEvidence,
			AbuseHostname,
			AbuseReport,
			MachineConnectionCoverage,
			MachinePublicAddress,
			WorkloadConnectionRecord,
		]),
		AuthModule,
		EmailModule,
		MachineModule,
		NetworkingModule,
		OrganizationModule,
		RedisConnectionModule,
		WorkloadModule,
		SettingsModule,
	],
	controllers: [
		AbuseAppealController,
		AbuseReportController,
		AdminAbuseAppealController,
		AdminAbuseCaseController,
		AdminAbuseReportController,
		HostIspComplaintController,
		MachineAbuseReportController,
		SignedInAbuseReportController,
	],
	providers: [
		AbuseAppealService,
		AbuseCaseActionService,
		AbuseCaseReviewService,
		AbuseCaseService,
		AbuseCounterNoticeService,
		AbuseEnforcementService,
		AbuseEvidenceService,
		AbuseIntakeService,
		AbuseLadderService,
		AbuseListedReportService,
		AbuseNewWorkloadListener,
		AbuseReportReviewService,
		AbuseReportService,
		AbuseThreatListService,
		IspComplaintService,
	],
	exports: [
		AbuseCaseService,
		AbuseCounterNoticeService,
		AbuseListedReportService,
	],
})
export class AbuseModule {}
