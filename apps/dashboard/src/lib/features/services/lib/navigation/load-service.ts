/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ServiceKind } from '@snapflow/api-client';
import { error } from '@sveltejs/kit';
import type { QueryClient } from '@tanstack/svelte-query';
import { loadOrNotFound } from '#lib/api/client/load-or-not-found.ts';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import { serviceQueryOptions } from '#lib/api/services/services.ts';

const SERVICE_NOT_FOUND = 'Service not found';

interface ServiceRouteParams {
	serviceId: string;
	environmentId: string;
	kind: ServiceKind;
}

export async function loadService(
	queryClient: QueryClient,
	{ serviceId, environmentId, kind }: ServiceRouteParams
): Promise<void> {
	const service = await loadOrNotFound(
		queryClient,
		serviceQueryOptions(serviceId),
		SERVICE_NOT_FOUND
	);
	if (
		service &&
		(service.kind !== kind || service.environmentId !== environmentId)
	) {
		error(HttpStatus.NOT_FOUND, SERVICE_NOT_FOUND);
	}
}
