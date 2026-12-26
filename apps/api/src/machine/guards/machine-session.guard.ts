/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { FailedAuthenticationLimiter } from '../../infra/rate-limit/services/failed-authentication-limiter.service';
import { ERASE_ORDER_ACCESS_KEY } from '../decorators/erase-order-access.decorator';
import type { MachineSession } from '../entities/machine-session.entity';
import { MachineSessionExpiry } from '../enums/machine-session-expiry.enum';
import { MachineSessionService } from '../services/connection/machine-session.service';

export const MACHINE_SESSION_REQUEST_PROPERTY = 'machineSession' as const;

export type MachineSessionRequest = Request & {
	[MACHINE_SESSION_REQUEST_PROPERTY]?: MachineSession;
	user?: MachineAuthContext;
};

@Injectable()
export class MachineSessionGuard {
	protected readonly expiry: MachineSessionExpiry =
		MachineSessionExpiry.ENFORCED;

	constructor(
		private readonly machineSessionService: MachineSessionService,
		private readonly failedAuthentication: FailedAuthenticationLimiter,
		private readonly reflector: Reflector
	) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const request = context.switchToHttp().getRequest<MachineSessionRequest>();
		const authenticated = await this.failedAuthentication.guard(request, () =>
			this.machineSessionService.authenticate(request, this.expiry)
		);
		const reachesEraseOrder = this.reflector.getAllAndOverride<boolean>(
			ERASE_ORDER_ACCESS_KEY,
			[context.getHandler(), context.getClass()]
		);
		if (!reachesEraseOrder) {
			await this.machineSessionService.assertNotEraseOrdered(
				authenticated.machine
			);
		}
		request[MACHINE_SESSION_REQUEST_PROPERTY] = authenticated.session;
		request.user = {
			role: 'machine',
			machineId: authenticated.machine.id,
			machine: authenticated.machine,
		};
		return true;
	}
}

@Injectable()
export class MachineSessionRenewalGuard extends MachineSessionGuard {
	protected override readonly expiry = MachineSessionExpiry.RENEWABLE;
}
