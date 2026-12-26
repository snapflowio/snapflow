/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import * as z from 'zod';
import { errorMessage } from '../../common/utils/error/error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { WEB_RISK_LOOKUP } from '../constants/abuse-threat-list.constants';

const lookupResponseSchema = z.object({
	threat: z.object({ threatTypes: z.array(z.string()).min(1) }).optional(),
});

@Injectable()
export class AbuseThreatListService {
	private readonly logger = new Logger(AbuseThreatListService.name);

	constructor(private readonly config: TypedConfigService) {}

	get enabled(): boolean {
		return this.config.get('abuse').webRiskApiKey !== undefined;
	}

	async lists(url: string): Promise<boolean> {
		const { webRiskApiKey } = this.config.get('abuse');
		if (!webRiskApiKey) return false;
		const query = new URLSearchParams({ uri: url });
		for (const threatType of WEB_RISK_LOOKUP.threatTypes) {
			query.append('threatTypes', threatType);
		}
		try {
			const response = await fetch(`${WEB_RISK_LOOKUP.url}?${query}`, {
				headers: { [WEB_RISK_LOOKUP.keyHeader]: webRiskApiKey },
				signal: AbortSignal.timeout(WEB_RISK_LOOKUP.timeoutMilliseconds),
			});
			if (!response.ok) {
				await response.body?.cancel();
				throw new Error(`Web Risk answered HTTP ${response.status}`);
			}
			const { threat } = lookupResponseSchema.parse(await response.json());
			return threat !== undefined;
		} catch (error) {
			this.logger.warn(
				`Could not look up a reported URL on the threat list: ${errorMessage(error)}`
			);
			return false;
		}
	}
}
