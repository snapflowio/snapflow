/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Job } from '../entities/job.entity';
import {
	type JobRegistrySources,
	jobRegistrySourcesSchema,
} from '../schemas/job-registry-sources.schema';
import type {
	StoredJobMember,
	StoredJobPayload,
} from '../types/stored-job-payload.types';

export function jobRegistrySources(job: Job): JobRegistrySources | undefined {
	return job.registrySources
		? jobRegistrySourcesSchema.parse(job.registrySources)
		: undefined;
}

export function storedJobMember<Kind extends keyof StoredJobPayload>(
	job: Job,
	payload: StoredJobPayload,
	kind: Kind
): StoredJobMember<Kind> {
	const value = payload[kind];
	if (value === undefined) {
		throw new Error(`The ${job.type} job ${job.id} has no ${kind} payload`);
	}
	return value;
}
