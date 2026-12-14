/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { SandboxEvents } from '../../sandbox/constants/sandbox-events.constants';
import type { SandboxEvent } from '../../sandbox/events/sandbox.event';
import { TemplateDeploymentReconcilerService } from '../services/template-deployment-reconciler.service';

@Injectable()
export class TemplateSandboxEventListener {
	constructor(
		private readonly reconciler: TemplateDeploymentReconcilerService
	) {}

	@OnEvent(SandboxEvents.STATE_UPDATED)
	onStateUpdated(event: SandboxEvent): void {
		this.reconcile(event);
	}

	@OnEvent(SandboxEvents.DESIRED_STATE_UPDATED)
	onDesiredStateUpdated(event: SandboxEvent): void {
		this.reconcile(event);
	}

	private reconcile({ sandbox }: SandboxEvent): void {
		void this.reconciler.reconcileSandbox(sandbox.id);
	}
}
