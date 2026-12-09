/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { errorMessage } from '../../common/utils/error/error.util';
import { SandboxEvents } from '../../sandbox/constants/sandbox-events.constants';
import type { SandboxDestroyedEvent } from '../../sandbox/events/sandbox-destroyed.event';
import { AbuseEvidenceService } from '../services/abuse-evidence.service';

@Injectable()
export class AbuseDestructionEvidenceListener {
	private readonly logger = new Logger(AbuseDestructionEvidenceListener.name);

	constructor(private readonly evidence: AbuseEvidenceService) {}

	@OnEvent(SandboxEvents.DESTROYED)
	async handleSandboxDestroyed(event: SandboxDestroyedEvent): Promise<void> {
		await this.evidence
			.captureBeforeDestruction(event.sandbox.id)
			.catch((error: unknown) =>
				this.logger.warn(
					`Could not preserve abuse evidence for destroyed sandbox ${event.sandbox.id}: ${errorMessage(error)}`
				)
			);
	}
}
