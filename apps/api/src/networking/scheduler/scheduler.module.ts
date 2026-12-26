/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { CloudflareModule } from '../../cloudflare/cloudflare.module';
import { RedisConnectionModule } from '../../infra/redis/redis.module';
import { NetworkingModule } from '../networking.module';
import { CloudflareOriginPullJob } from './jobs/cloudflare-origin-pull.job';
import { ControlSnapshotRefreshJob } from './jobs/control-snapshot-refresh.job';
import { DestroyedWorkloadNetworkJob } from './jobs/destroyed-workload-network.job';
import { EdgeReachabilityJob } from './jobs/edge-reachability.job';
import { ExposureReconciliationWorkerJob } from './jobs/exposure-reconciliation-worker.job';
import { ManagedDnsJob } from './jobs/managed-dns.job';
import { ManagedHostnameReleaseJob } from './jobs/managed-hostname-release.job';
import { SystemExposureLeaseJob } from './jobs/system-exposure-lease.job';
import { SystemExposureProvisionerJob } from './jobs/system-exposure-provisioner.job';

@Module({
	imports: [RedisConnectionModule, CloudflareModule, NetworkingModule],
	providers: [
		CloudflareOriginPullJob,
		ControlSnapshotRefreshJob,
		DestroyedWorkloadNetworkJob,
		EdgeReachabilityJob,
		ExposureReconciliationWorkerJob,
		ManagedDnsJob,
		ManagedHostnameReleaseJob,
		SystemExposureLeaseJob,
		SystemExposureProvisionerJob,
	],
})
export class NetworkingSchedulerModule {}
