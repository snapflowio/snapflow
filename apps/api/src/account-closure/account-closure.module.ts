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
import { DestinationModule } from '../destination/destination.module';
import { GitProviderModule } from '../git-provider/git-provider.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineModule } from '../machine/machine.module';
import { OrganizationModule } from '../organization/organization.module';
import { ProjectModule } from '../project/project.module';
import { RegistryModule } from '../registry/registry.module';
import { SecretsModule } from '../secrets/secrets.module';
import { ServiceModule } from '../service/service.module';
import { SettlementFundsModule } from '../settlement/settlement-funds.module';
import { SnapshotModule } from '../snapshot/snapshot.module';
import { SshKeyModule } from '../ssh-key/ssh-key.module';
import { VolumeModule } from '../volume/volume.module';
import { WorkloadModule } from '../workload/workload.module';
import { AccountDeletionController } from './controllers/account-deletion.controller';
import { AdminAccountClosureController } from './controllers/admin-account-closure.controller';
import { AccountClosure } from './entities/account-closure.entity';
import { AccountClosureNoticeListener } from './managers/account-closure-notice.listener';
import { AccountClosureService } from './services/account-closure.service';
import { AccountClosureJobService } from './services/account-closure-job.service';
import { OrganizationTeardownService } from './services/organization-teardown.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([AccountClosure]),
		AuthModule,
		DestinationModule,
		GitProviderModule,
		MachineModule,
		OrganizationModule,
		ProjectModule,
		RedisConnectionModule,
		RegistryModule,
		SecretsModule,
		ServiceModule,
		SettlementFundsModule,
		SnapshotModule,
		SshKeyModule,
		VolumeModule,
		WorkloadModule,
	],
	controllers: [AccountDeletionController, AdminAccountClosureController],
	providers: [
		AccountClosureJobService,
		AccountClosureNoticeListener,
		AccountClosureService,
		OrganizationTeardownService,
	],
	exports: [AccountClosureJobService],
})
export class AccountClosureModule {}
