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
import { BillingModule } from '../billing/billing.module';
import { ControlWakeModule } from '../infra/control-wake/control-wake.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { LocationModule } from '../location/location.module';
import { MarketplaceModule } from '../marketplace/marketplace.module';
import { ExposureReconciliationQueueService } from '../networking/services/exposure/exposure-reconciliation-queue.service';
import { NetworkControlVersionService } from '../networking/services/network-control-version.service';
import { OrganizationModule } from '../organization/organization.module';
import { RegistryModule } from '../registry/registry.module';
import { SecretsModule } from '../secrets/secrets.module';
import { SettingsModule } from '../settings/settings.module';
import { SettlementModule } from '../settlement/settlement.module';
import { AdminMachineController } from './controllers/admin-machine.controller';
import { MachineController } from './controllers/machine.controller';
import { MachineEnrollmentController } from './controllers/machine-enrollment.controller';
import { MachineEnrollmentKeyController } from './controllers/machine-enrollment-key.controller';
import { MachineReportController } from './controllers/machine-report.controller';
import { MachineSessionController } from './controllers/machine-session.controller';
import { MachineUpdateController } from './controllers/machine-update.controller';
import { Machine } from './entities/machine.entity';
import { MachineAssessment } from './entities/machine-assessment.entity';
import { MachineHealthGap } from './entities/machine-health-gap.entity';
import { MachineHostKey } from './entities/machine-host-key.entity';
import { MachineObservation } from './entities/machine-observation.entity';
import { MachineQualificationChallenge } from './entities/machine-qualification-challenge.entity';
import { MachineQualificationEvidence } from './entities/machine-qualification-evidence.entity';
import { MachineReliabilityEvent } from './entities/machine-reliability-event.entity';
import { MachineRevocation } from './entities/machine-revocation.entity';
import { MachineSession } from './entities/machine-session.entity';
import { MachineSnapshotTarget } from './entities/machine-snapshot-target.entity';
import { MachineUsageReceipt } from './entities/machine-usage-receipt.entity';
import { MachineWorkloadOutcome } from './entities/machine-workload-outcome.entity';
import { MachineConnectionCredentialService } from './services/connection/machine-connection-credential.service';
import { MachineEdgeFenceService } from './services/connection/machine-edge-fence.service';
import { MachineLocationService } from './services/connection/machine-location.service';
import { MachineProofService } from './services/connection/machine-proof.service';
import { MachineRegistrationService } from './services/connection/machine-registration.service';
import { MachineRuntimePolicyService } from './services/connection/machine-runtime-policy.service';
import { MachineSessionService } from './services/connection/machine-session.service';
import { DesiredSnapshotSetService } from './services/desired-state/desired-snapshot-set.service';
import { MachineDesiredStateService } from './services/desired-state/machine-desired-state.service';
import { MachineDesiredStateRevisionService } from './services/desired-state/machine-desired-state-revision.service';
import { MachineSnapshotCredentialsService } from './services/desired-state/machine-snapshot-credentials.service';
import { MachineSnapshotTargetService } from './services/desired-state/machine-snapshot-target.service';
import { MachineWorkloadSecretsService } from './services/desired-state/machine-workload-secrets.service';
import { MachineEnrollmentService } from './services/enrollment/machine-enrollment.service';
import { MachineEnrollmentKeyDirectoryService } from './services/enrollment/machine-enrollment-key-directory.service';
import { MachineHostSettingsService } from './services/host-settings/machine-host-settings.service';
import { MachineService } from './services/machine.service';
import { MachineAdministrationService } from './services/machine-administration.service';
import { MachineDecommissionService } from './services/machine-decommission.service';
import { MachineDirectoryService } from './services/machine-directory.service';
import { MachineHealthService } from './services/machine-health.service';
import { MachineJobNotificationService } from './services/machine-job-notification.service';
import { MachinePlatformObservationService } from './services/machine-platform-observation.service';
import { MachineRevocationService } from './services/machine-revocation.service';
import { MachineTrustService } from './services/machine-trust.service';
import { MachineAssessmentService } from './services/qualification/machine-assessment.service';
import { MachineQualificationService } from './services/qualification/machine-qualification.service';
import { MachineQualificationAppraisalService } from './services/qualification/machine-qualification-appraisal.service';
import { MachineReassessmentService } from './services/qualification/machine-reassessment.service';
import { MachineReliabilityService } from './services/qualification/machine-reliability.service';
import { MachineReliabilityRetentionService } from './services/qualification/machine-reliability-retention.service';
import { MachineReportService } from './services/reports/machine-report.service';
import { MachineTrafficService } from './services/reports/machine-traffic.service';
import { MachineUpdateDecisionService } from './services/updates/machine-update-decision.service';
import { MachineUsageService } from './services/usage/machine-usage.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			Machine,
			MachineAssessment,
			MachineHealthGap,
			MachineHostKey,
			MachineObservation,
			MachineQualificationChallenge,
			MachineQualificationEvidence,
			MachineReliabilityEvent,
			MachineRevocation,
			MachineSession,
			MachineSnapshotTarget,
			MachineUsageReceipt,
			MachineWorkloadOutcome,
		]),
		AuthModule,
		BillingModule,
		ControlWakeModule,
		RegistryModule,
		EncryptionModule,
		MarketplaceModule,
		OrganizationModule,
		RedisConnectionModule,
		LocationModule,
		SecretsModule,
		SettingsModule,
		SettlementModule,
	],
	controllers: [
		MachineEnrollmentKeyController,
		MachineEnrollmentController,
		MachineReportController,
		MachineUpdateController,
		MachineController,
		MachineSessionController,
		AdminMachineController,
	],
	providers: [
		DesiredSnapshotSetService,
		ExposureReconciliationQueueService,
		MachineAdministrationService,
		MachineAssessmentService,
		MachineConnectionCredentialService,
		MachineRuntimePolicyService,
		MachineDecommissionService,
		MachineDesiredStateRevisionService,
		MachineDesiredStateService,
		MachineEdgeFenceService,
		MachineEnrollmentKeyDirectoryService,
		MachineEnrollmentService,
		MachineHealthService,
		MachineReportService,
		MachineJobNotificationService,
		MachineDirectoryService,
		MachineHostSettingsService,
		MachinePlatformObservationService,
		MachineProofService,
		MachineQualificationAppraisalService,
		MachineQualificationService,
		MachineReassessmentService,
		MachineRegistrationService,
		MachineRevocationService,
		MachineLocationService,
		MachineReliabilityRetentionService,
		MachineReliabilityService,
		MachineTrafficService,
		MachineWorkloadSecretsService,
		MachineService,
		MachineSessionService,
		MachineSnapshotCredentialsService,
		MachineSnapshotTargetService,
		MachineTrustService,
		MachineUpdateDecisionService,
		MachineUsageService,
		NetworkControlVersionService,
	],
	exports: [
		DesiredSnapshotSetService,
		MachineAdministrationService,
		MachineAssessmentService,
		MachineDecommissionService,
		MachineDesiredStateRevisionService,
		MachineDesiredStateService,
		MachineHealthService,
		MachineJobNotificationService,
		MachineDirectoryService,
		MachineHostSettingsService,
		MachinePlatformObservationService,
		MachineQualificationAppraisalService,
		MachineQualificationService,
		MachineReassessmentService,
		MachineRegistrationService,
		MachineRevocationService,
		MachineReliabilityRetentionService,
		MachineReliabilityService,
		MachineTrafficService,
		MachineWorkloadSecretsService,
		MachineService,
		MachineSessionService,
		MachineSnapshotCredentialsService,
		MachineSnapshotTargetService,
		MachineUsageService,
	],
})
export class MachineModule {}
