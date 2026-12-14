/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	Injectable,
	Logger,
	type OnApplicationBootstrap,
	type OnApplicationShutdown,
} from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import { CONTROL_PLANE_LIVENESS } from '../constants/control-plane-liveness.constants';
import { beatControlPlaneLiveness } from '../queries/control-plane-liveness.query';

@Injectable()
export class ControlPlaneLivenessService
	implements OnApplicationBootstrap, OnApplicationShutdown
{
	private readonly logger = new Logger(ControlPlaneLivenessService.name);
	private timer: NodeJS.Timeout | undefined;
	private beating = false;

	constructor(private readonly entityManager: EntityManager) {}

	onApplicationBootstrap(): void {
		this.timer = setInterval(
			() => this.beat(),
			CONTROL_PLANE_LIVENESS.beatIntervalMilliseconds
		);
		this.timer.unref();
		this.beat();
	}

	onApplicationShutdown(): void {
		clearInterval(this.timer);
		this.timer = undefined;
	}

	private beat(): void {
		if (this.beating) return;
		this.beating = true;
		void beatControlPlaneLiveness(this.entityManager.fork())
			.catch((error: unknown) => {
				this.logger.warn(
					`Could not record control plane liveness: ${errorMessage(error)}`
				);
			})
			.finally(() => {
				this.beating = false;
			});
	}
}
