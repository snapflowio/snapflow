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
import { CloudflareModule } from '../cloudflare/cloudflare.module';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { ControlWakeModule } from '../infra/control-wake/control-wake.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineModule } from '../machine/machine.module';
import { OrganizationModule } from '../organization/organization.module';
import { SettingsModule } from '../settings/settings.module';
import { WorkloadModule } from '../workload/workload.module';
import { AdminEdgeController } from './controllers/admin-edge.controller';
import { AdminExposureCutoverController } from './controllers/admin-exposure-cutover.controller';
import { EdgeHeartbeatController } from './controllers/edge-heartbeat.controller';
import { EdgeIdentityController } from './controllers/edge-identity.controller';
import { EdgeProtectedAccessController } from './controllers/edge-protected-access.controller';
import { EdgeRouteController } from './controllers/edge-route.controller';
import { EdgeTlsController } from './controllers/edge-tls.controller';
import { EdgeUsageController } from './controllers/edge-usage.controller';
import { MachineTunnelController } from './controllers/machine-tunnel.controller';
import { Edge } from './entities/edge.entity';
import { EdgeSession } from './entities/edge-session.entity';
import { EdgeUsageCheckpoint } from './entities/edge-usage-checkpoint.entity';
import { Exposure } from './entities/exposure.entity';
import { ExposureBackend } from './entities/exposure-backend.entity';
import { ExposureReconciliation } from './entities/exposure-reconciliation.entity';
import { MachineEdgeBinding } from './entities/machine-edge-binding.entity';
import { ManagedHostname } from './entities/managed-hostname.entity';
import { PublicPortReservation } from './entities/public-port-reservation.entity';
import { ControlSnapshotRefreshService } from './services/control-snapshot-refresh.service';
import { EdgeService } from './services/edge/edge.service';
import { EdgeActivityService } from './services/edge/edge-activity.service';
import { EdgeEnrollmentService } from './services/edge/edge-enrollment.service';
import { EdgeHeartbeatService } from './services/edge/edge-heartbeat.service';
import { EdgeListenerAllocationService } from './services/edge/edge-listener-allocation.service';
import { EdgePlacementService } from './services/edge/edge-placement.service';
import { EdgeReachabilityService } from './services/edge/edge-reachability.service';
import { EdgeRouteSnapshotService } from './services/edge/edge-route-snapshot.service';
import { EdgeSessionService } from './services/edge/edge-session.service';
import { EdgeTlsBundleService } from './services/edge/edge-tls-bundle.service';
import { EdgeUsageService } from './services/edge/edge-usage.service';
import { ExposureService } from './services/exposure/exposure.service';
import { ExposureActivationService } from './services/exposure/exposure-activation.service';
import { ExposureCutoverService } from './services/exposure/exposure-cutover.service';
import { ExposureDeactivationService } from './services/exposure/exposure-deactivation.service';
import { ExposureDrainService } from './services/exposure/exposure-drain.service';
import { ExposureMaterializationLockService } from './services/exposure/exposure-materialization-lock.service';
import { ExposureMaterializerService } from './services/exposure/exposure-materializer.service';
import { ExposureProvisioningService } from './services/exposure/exposure-provisioning.service';
import { ExposureReconciliationQueueService } from './services/exposure/exposure-reconciliation-queue.service';
import { ExposureReconciliationWorkerService } from './services/exposure/exposure-reconciliation-worker.service';
import { PublicPortReservationService } from './services/exposure/public-port-reservation.service';
import { ServiceExposureService } from './services/exposure/service-exposure.service';
import { MachineBindingTargetService } from './services/machine-tunnel/machine-binding-target.service';
import { MachineEdgeBindingFenceService } from './services/machine-tunnel/machine-edge-binding-fence.service';
import { MachineTunnelCertificateService } from './services/machine-tunnel/machine-tunnel-certificate.service';
import { MachineTunnelObservationService } from './services/machine-tunnel/machine-tunnel-observation.service';
import { MachineTunnelPlanService } from './services/machine-tunnel/machine-tunnel-plan.service';
import { VaultTunnelCertificateSigner } from './services/machine-tunnel/vault-tunnel-certificate-signer.service';
import { ManagedHostnameService } from './services/managed-hostname.service';
import { NetworkControlVersionService } from './services/network-control-version.service';
import { AccessPrincipalStandingService } from './services/protected-access/access-principal-standing.service';
import { ProtectedAccessGrantService } from './services/protected-access/protected-access-grant.service';
import { ProtectedAccessSessionService } from './services/protected-access/protected-access-session.service';
import { ProtectedAccessSessionStandingService } from './services/protected-access/protected-access-session-standing.service';
import { SystemExposureLeaseService } from './services/system-exposure/system-exposure-lease.service';
import { SystemExposureProvisionerService } from './services/system-exposure/system-exposure-provisioner.service';
import { WorkloadNetworkLifecycleService } from './services/workload-network-lifecycle.service';

const NETWORKING_ENTITIES = [
	Edge,
	EdgeSession,
	Exposure,
	ExposureBackend,
	MachineEdgeBinding,
	ManagedHostname,
	EdgeUsageCheckpoint,
	ExposureReconciliation,
	PublicPortReservation,
];

@Module({
	imports: [
		MikroOrmModule.forFeature(NETWORKING_ENTITIES),
		AuthModule,
		BillingModule,
		ControlWakeModule,
		IdempotencyModule,
		RedisConnectionModule,
		WorkloadModule,
		MachineModule,
		OrganizationModule,
		CloudflareModule,
		SettingsModule,
	],
	controllers: [
		AdminEdgeController,
		AdminExposureCutoverController,
		EdgeIdentityController,
		EdgeHeartbeatController,
		EdgeRouteController,
		EdgeTlsController,
		EdgeUsageController,
		EdgeProtectedAccessController,
		MachineTunnelController,
	],
	providers: [
		EdgeActivityService,
		EdgeService,
		EdgeEnrollmentService,
		EdgeHeartbeatService,
		EdgeSessionService,
		EdgeRouteSnapshotService,
		EdgeTlsBundleService,
		ExposureService,
		EdgeUsageService,
		EdgePlacementService,
		EdgeReachabilityService,
		EdgeListenerAllocationService,
		NetworkControlVersionService,
		ExposureActivationService,
		ExposureCutoverService,
		ExposureDeactivationService,
		ExposureDrainService,
		ExposureMaterializationLockService,
		ExposureMaterializerService,
		ExposureProvisioningService,
		ExposureReconciliationQueueService,
		ExposureReconciliationWorkerService,
		PublicPortReservationService,
		ServiceExposureService,
		ProtectedAccessGrantService,
		ProtectedAccessSessionService,
		ProtectedAccessSessionStandingService,
		AccessPrincipalStandingService,
		MachineBindingTargetService,
		MachineEdgeBindingFenceService,
		MachineTunnelPlanService,
		ManagedHostnameService,
		WorkloadNetworkLifecycleService,
		SystemExposureProvisionerService,
		SystemExposureLeaseService,
		ControlSnapshotRefreshService,
		MachineTunnelObservationService,
		MachineTunnelCertificateService,
		VaultTunnelCertificateSigner,
	],
	exports: [
		AccessPrincipalStandingService,
		MachineTunnelPlanService,
		NetworkControlVersionService,
		EdgeService,
		EdgeSessionService,
		EdgeReachabilityService,
		SystemExposureLeaseService,
		ProtectedAccessGrantService,
		ControlSnapshotRefreshService,
		ExposureReconciliationQueueService,
		ExposureReconciliationWorkerService,
		WorkloadNetworkLifecycleService,
		SystemExposureProvisionerService,
		ExposureProvisioningService,
		ExposureService,
		PublicPortReservationService,
		ServiceExposureService,
		ManagedHostnameService,
	],
})
export class NetworkingModule {}
