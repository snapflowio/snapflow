/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { OrganizationAuthContext } from '../../../common/types/organization-auth-context.types';
import { GRACEFUL_STOP } from '../../../workload/constants/workload-stop.constants';
import type {
	MoveSandboxDto,
	StartSandboxDto,
} from '../../../workload/dto/placement.dto';
import type { WorkloadStopRequest } from '../../../workload/dto/stop-workload-query.dto';
import { WorkloadApiKeyBudgetService } from '../../../workload/services/admission/workload-api-key-budget.service';
import { WorkloadArchiveService } from '../../../workload/services/lifecycle/workload-archive.service';
import { WorkloadLifecycleService } from '../../../workload/services/lifecycle/workload-lifecycle.service';
import { WorkloadRecoveryService } from '../../../workload/services/lifecycle/workload-recovery.service';
import type { StartAdmission } from '../../../workload/types/start-admission.types';
import type { Sandbox } from '../../entities/sandbox.entity';
import { deletesImmediatelyOnStop } from '../../utils/runtime/ephemeral.util';
import { SandboxService } from '../core/sandbox.service';

@Injectable()
export class SandboxLifecycleService {
	constructor(
		private readonly sandboxes: SandboxService,
		private readonly workloads: WorkloadLifecycleService,
		private readonly archives: WorkloadArchiveService,
		private readonly recovery: WorkloadRecoveryService,
		private readonly apiKeyBudgets: WorkloadApiKeyBudgetService
	) {}

	async archive(
		sandboxIdOrName: string,
		organizationId: string
	): Promise<Sandbox> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		await this.archives.archive(sandbox.workload);
		return this.sandboxes.reload(sandbox);
	}

	async destroy(
		sandboxIdOrName: string,
		organizationId: string
	): Promise<Sandbox> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		await this.workloads.destroy(sandbox.workload);
		return this.sandboxes.reload(sandbox);
	}

	async start(
		sandboxIdOrName: string,
		authContext: OrganizationAuthContext,
		input: StartSandboxDto
	): Promise<Sandbox> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId
		);
		await this.workloads.start(
			sandbox.workload,
			input,
			this.startAdmission(authContext, sandbox)
		);
		return this.sandboxes.reload(sandbox);
	}

	async recover(
		sandboxIdOrName: string,
		authContext: OrganizationAuthContext,
		skipStart?: boolean
	): Promise<Sandbox> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId
		);
		await this.recovery.recover(
			sandbox.workload,
			this.startAdmission(authContext, sandbox),
			skipStart
		);
		return this.sandboxes.reload(sandbox);
	}

	async move(
		sandboxIdOrName: string,
		authContext: OrganizationAuthContext,
		input: MoveSandboxDto
	): Promise<Sandbox> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId
		);
		await this.workloads.move(
			sandbox.workload,
			input,
			this.startAdmission(authContext, sandbox)
		);
		return this.sandboxes.reload(sandbox);
	}

	async stop(
		sandboxIdOrName: string,
		organizationId: string,
		stop: WorkloadStopRequest = GRACEFUL_STOP
	): Promise<Sandbox> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		await this.workloads.stop(sandbox.workload, stop, {
			destroy: deletesImmediatelyOnStop(sandbox),
		});
		return this.sandboxes.reload(sandbox);
	}

	private startAdmission(
		authContext: OrganizationAuthContext,
		{ workload }: Sandbox
	): StartAdmission {
		return (manager) =>
			this.apiKeyBudgets.assertRuns(manager, authContext, workload.id);
	}
}
