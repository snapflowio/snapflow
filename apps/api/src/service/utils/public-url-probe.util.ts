/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EDGE_ERROR_HEADER } from '@snapflow/schemas/networking/constants/edge-error.constants';
import { errorMessage } from '../../common/utils/error/error.util';
import {
	OUTBOUND_GET_METHOD,
	OUTBOUND_MESSAGE,
} from '../../infra/outbound/constants/outbound.constants';
import { OutboundDestinationError } from '../../infra/outbound/exceptions/outbound-destination.exception';
import type { OutboundResponse } from '../../infra/outbound/types/outbound.types';
import type { OutboundHttpClient } from '../../infra/outbound/utils/outbound-http-client.util';
import {
	PublicUrlFailureKind,
	SERVICE_REACHABILITY,
	SERVICE_REACHABILITY_FAILURE,
	UNREACHABLE_EDGE_ERRORS,
	UNREACHABLE_STATUSES,
} from '../constants/service-reachability.constants';

export type PublicUrlProbe =
	| { readonly reachable: true }
	| {
			readonly reachable: false;
			readonly kind: PublicUrlFailureKind;
			readonly failure: string;
	  }
	| null;

function rootCause(error: unknown): unknown {
	const cause = error instanceof Error ? error.cause : undefined;
	if (cause instanceof AggregateError) return cause.errors.at(0) ?? cause;
	return cause ?? error;
}

function refusedDestination(error: unknown): boolean {
	const cause = rootCause(error);
	return [error, cause].some(
		(candidate) =>
			candidate instanceof OutboundDestinationError &&
			candidate.message !== OUTBOUND_MESSAGE.UNRESOLVED
	);
}

function requestFailure(error: unknown): string {
	const cause = rootCause(error);
	const code =
		cause instanceof Error && 'code' in cause && typeof cause.code === 'string'
			? cause.code
			: null;
	return errorMessage(cause) || code || errorMessage(error);
}

function edgeError(headers: OutboundResponse['headers']): string | null {
	const value = headers[EDGE_ERROR_HEADER];
	return (Array.isArray(value) ? value.at(0) : value) ?? null;
}

function unanswered(url: string, error: unknown): PublicUrlProbe {
	return refusedDestination(error)
		? {
				reachable: false,
				kind: PublicUrlFailureKind.DESTINATION,
				failure: SERVICE_REACHABILITY_FAILURE.destination(url),
			}
		: {
				reachable: false,
				kind: PublicUrlFailureKind.NO_ANSWER,
				failure: SERVICE_REACHABILITY_FAILURE.noAnswer(
					url,
					requestFailure(error)
				),
			};
}

export async function probePublicUrl(
	client: OutboundHttpClient,
	url: string
): Promise<PublicUrlProbe> {
	let response: OutboundResponse;
	try {
		response = await client.request({
			url,
			method: OUTBOUND_GET_METHOD,
			headers: { 'user-agent': SERVICE_REACHABILITY.USER_AGENT },
			maxRedirects: 0,
			maxResponseBytes: SERVICE_REACHABILITY.MAXIMUM_BODY_BYTES,
		});
	} catch (error) {
		return unanswered(url, error);
	}
	const edge = edgeError(response.headers);
	if (edge !== null) {
		return UNREACHABLE_EDGE_ERRORS.has(edge)
			? {
					reachable: false,
					kind: PublicUrlFailureKind.EDGE,
					failure: SERVICE_REACHABILITY_FAILURE.edge(url, edge),
				}
			: null;
	}
	if (UNREACHABLE_STATUSES.has(response.status)) {
		return {
			reachable: false,
			kind: PublicUrlFailureKind.STATUS,
			failure: SERVICE_REACHABILITY_FAILURE.status(url, response.status),
		};
	}
	return { reachable: true };
}

export function answered(probe: PublicUrlProbe): boolean {
	return (
		probe === null ||
		probe.reachable ||
		probe.kind !== PublicUrlFailureKind.NO_ANSWER
	);
}
