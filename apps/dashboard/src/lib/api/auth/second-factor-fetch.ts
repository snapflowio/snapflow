/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import { secondFactorPurpose } from './second-factor.ts';
import { secondFactorStepUp } from './second-factor-step-up.svelte.ts';

export type Fetcher = (
	input: RequestInfo | URL,
	init?: RequestInit
) => Promise<Response>;

async function readResponseBody(response: Response): Promise<unknown> {
	try {
		return await response.clone().json();
	} catch {
		return null;
	}
}

export function withSecondFactorStepUp(fetcher: Fetcher): Fetcher {
	return async (input, init) => {
		const request = new Request(input, init);
		const response = await fetcher(request.clone());
		if (response.status !== HttpStatus.FORBIDDEN) return response;
		const purpose = secondFactorPurpose(await readResponseBody(response));
		if (!(purpose && (await secondFactorStepUp.request(purpose)))) {
			return response;
		}
		return fetcher(request);
	};
}
