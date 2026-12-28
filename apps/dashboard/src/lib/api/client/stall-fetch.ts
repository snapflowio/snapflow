/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Fetcher } from '#lib/api/auth/second-factor-fetch.ts';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import { TIMEOUT_ERROR_NAME } from '#lib/api/errors/snapflow-error.ts';

const STALL_MILLISECONDS = 60_000;
const STALL_MESSAGE = 'The connection stopped sending data.';

class StallTimer {
	readonly #controller = new AbortController();
	#timer: ReturnType<typeof setTimeout> | undefined;

	get signal(): AbortSignal {
		return this.#controller.signal;
	}

	restart = (): void => {
		this.stop();
		this.#timer = setTimeout(
			() =>
				this.#controller.abort(
					new DOMException(STALL_MESSAGE, TIMEOUT_ERROR_NAME)
				),
			STALL_MILLISECONDS
		);
	};

	stop = (): void => clearTimeout(this.#timer);
}

function abortWhenStalled(response: Response, stall: StallTimer): Response {
	if (!response.body || response.status === HttpStatus.NO_CONTENT) {
		stall.stop();
		return response;
	}
	stall.restart();
	const body = response.body.pipeThrough(
		new TransformStream<Uint8Array, Uint8Array>({
			transform(chunk, stream) {
				stall.restart();
				stream.enqueue(chunk);
			},
			flush: stall.stop,
		})
	);
	return new Response(body, response);
}

async function fetchWithStall(
	request: Request,
	stall: StallTimer
): Promise<Response> {
	try {
		const response = await fetch(request, {
			signal: AbortSignal.any([request.signal, stall.signal]),
		});
		return abortWhenStalled(response, stall);
	} catch (error) {
		stall.stop();
		throw error;
	}
}

export const fetchUntilStalled: Fetcher = (input, init) => {
	const stall = new StallTimer();
	stall.restart();
	return fetchWithStall(new Request(input, init), stall);
};

export const fetchUntilAnswerStalls: Fetcher = (input, init) =>
	fetchWithStall(new Request(input, init), new StallTimer());
