/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import type { LogStream } from '@snapflow/schemas/log/enums/log-stream.enum';
import type { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { Deployment } from '../entities/deployment.entity';

export interface DeploymentHandlerTarget {
	ownerKind: DeploymentOwnerKind;
	serviceKind: ServiceKind | null;
}

export type DeploymentRunRecord = Partial<
	Pick<
		Deployment,
		| 'machineId'
		| 'machineJobId'
		| 'buildId'
		| 'title'
		| 'description'
		| 'rolloutStartedAt'
	>
>;

export interface DeploymentStepContext {
	readonly deployment: Readonly<Deployment>;
	readonly signal: AbortSignal;
	readonly interruption: AbortSignal;
	log(lines: readonly string[], stream?: LogStream): Promise<void>;
	step<Result>(title: string, run: () => Promise<Result>): Promise<Result>;
	record(fields: DeploymentRunRecord): Promise<void>;
}

export interface DeploymentStepHandler {
	readonly targets: readonly DeploymentHandlerTarget[];
	run(context: DeploymentStepContext): Promise<void>;
	assertRestorable(config: string): void;
}
