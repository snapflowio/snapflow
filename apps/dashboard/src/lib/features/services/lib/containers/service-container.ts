/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ServiceContainer } from '@snapflow/api-client';
import * as z from 'zod';
import {
	type ServiceLocation,
	type ServicePage,
	servicePageHref,
} from '../navigation/service-routes.ts';

const FIRST_REPLICA_NUMBER = 1;

export const serviceContainerSearchSchema = z.object({
	container: z.string().optional().catch(undefined),
});

export function replicaNumber(replicaIndex: number): number {
	return replicaIndex + FIRST_REPLICA_NUMBER;
}

export function containerNames(
	containers: readonly ServiceContainer[]
): readonly string[] {
	return [...new Set(containers.map(({ name }) => name))];
}

export function serviceContainerHref(
	service: ServiceLocation,
	projectId: string,
	page: ServicePage,
	container: string
): string {
	return `${servicePageHref(service, projectId, page)}?${new URLSearchParams({ container })}`;
}
