/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type {
	StoredJobPayload,
	StoredJobUpload,
} from '../types/stored-job-payload.types';
import { LIVE_JOB_SQL, UNSETTLED_JOB_PROJECTIONS } from './job-liveness.query';

const UPLOAD_MEMBERS = [
	'execToObject',
	'archiveToObject',
] as const satisfies readonly (keyof StoredJobPayload)[];
const UPLOAD_PROPERTY = 'upload' satisfies keyof NonNullable<
	StoredJobPayload[(typeof UPLOAD_MEMBERS)[number]]
>;
const DESTINATION_PROPERTY = 'destinationId' satisfies keyof StoredJobUpload;
const OBJECT_KEY_PROPERTY = 'objectKey' satisfies keyof StoredJobUpload;

const JOB_UPLOAD_SQL = `COALESCE(${UPLOAD_MEMBERS.map(() => 'job.payload -> ? -> ?').join(', ')})`;

interface LiveUploadRow {
	live: boolean;
}

export async function hasLiveUpload(
	manager: EntityManager,
	destinationId: string,
	objectKeyPrefix: string
): Promise<boolean> {
	const [row] = await manager.execute<LiveUploadRow[]>(
		`SELECT EXISTS (
			SELECT 1 FROM (
				SELECT ${JOB_UPLOAD_SQL} AS upload FROM job WHERE ${LIVE_JOB_SQL}
			) live
			WHERE live.upload ->> ? = ?
			  AND starts_with(live.upload ->> ?, ?)
		) AS live`,
		[
			...UPLOAD_MEMBERS.flatMap((member) => [member, UPLOAD_PROPERTY]),
			UNSETTLED_JOB_PROJECTIONS,
			DESTINATION_PROPERTY,
			destinationId,
			OBJECT_KEY_PROPERTY,
			objectKeyPrefix,
		]
	);
	return row?.live ?? false;
}
