/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { IncomingMessage } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { COMPOSE_LIMITS } from '@snapflow/schemas/compose/constants/compose.constants';
import { SERVICE_MOUNT_LIMITS } from '@snapflow/schemas/service/constants/service-mount.constants';
import { type Express, json, raw } from 'express';
import { CONNECTION_REPORT_ROUTE } from '../../abuse/constants/isp-complaint.constants';
import {
	DEPLOY_WEBHOOK_PATH,
	DEPLOY_WEBHOOK_ROUTE,
	UNPARSED_BODY_PATHS,
	WEBHOOK_BODY_LIMIT,
} from '../../auto-deploy/constants/auto-deploy-route.constants';
import { API_GLOBAL_PREFIX } from '../../common/constants/api-path.constants';
import {
	JOB_CONTROLLER_PATH,
	JOB_STATUS_REQUEST_BODY_LIMIT,
	JOB_STATUS_ROUTE,
} from '../../machine-job/constants/job-execution.constants';
import {
	EDGE_CONTROLLER_PATH,
	EDGE_REPORT_BODY_LIMIT,
	EDGE_REPORT_ROUTE,
} from '../../networking/constants/edge.constants';
import {
	PROJECT_IMPORT_BODY_LIMIT,
	PROJECT_TRANSFER_ROUTE,
} from '../../project-transfer/constants/project-transfer.constants';
import {
	SERVICE_PATCH_BODY_LIMIT,
	SERVICE_PATCH_ROUTE,
} from '../../service/constants/service-patch.constants';

const REQUEST_BODY_LIMIT = '100kb';

const JSON_BYTES_PER_CHARACTER = 3;

const COMPOSE_FILE_COPIES = 2;

const COMPOSE_FILE_BODY_LIMIT =
	COMPOSE_FILE_COPIES * COMPOSE_LIMITS.FILE_LENGTH * JSON_BYTES_PER_CHARACTER;

const MOUNT_BODY_LIMIT =
	SERVICE_MOUNT_LIMITS.MAXIMUM_FILE_MOUNTS_BYTES * JSON_BYTES_PER_CHARACTER;

const COMPOSE_FILE_PATHS = ['compose', 'compose/:composeId/file'].map(
	(path) => `/${API_GLOBAL_PREFIX}/${path}`
);

const MOUNT_PATHS = ['services/:serviceId/mounts', 'mounts/:mountId'].map(
	(path) => `/${API_GLOBAL_PREFIX}/${path}`
);

const JOB_STATUS_PATH = `/${API_GLOBAL_PREFIX}/${JOB_CONTROLLER_PATH}/${JOB_STATUS_ROUTE}`;

const CONNECTION_REPORT_PATH = `/${API_GLOBAL_PREFIX}/${CONNECTION_REPORT_ROUTE.controller}/${CONNECTION_REPORT_ROUTE.path}`;

const EDGE_REPORT_PATHS = Object.values(EDGE_REPORT_ROUTE).map(
	(path) => `/${API_GLOBAL_PREFIX}/${EDGE_CONTROLLER_PATH}/${path}`
);

const DEPLOY_WEBHOOK_URL_PATH = `/${API_GLOBAL_PREFIX}/${DEPLOY_WEBHOOK_PATH}/${DEPLOY_WEBHOOK_ROUTE}`;

const UNPARSED_PATHS = UNPARSED_BODY_PATHS.map(
	(path) => `/${API_GLOBAL_PREFIX}/${path}`
);

const PATCH_PATHS = Object.values(SERVICE_PATCH_ROUTE).map(
	(path) => `/${API_GLOBAL_PREFIX}/${path}`
);

const PROJECT_IMPORT_PATHS = [
	PROJECT_TRANSFER_ROUTE.PREVIEW,
	PROJECT_TRANSFER_ROUTE.IMPORT,
].map((path) => `/${API_GLOBAL_PREFIX}/${path}`);

const JSON_MEDIA_TYPES: ReadonlySet<string> = new Set([
	'application/json',
	'text/json',
]);

const FORM_MEDIA_TYPE = 'application/x-www-form-urlencoded';

const MEDIA_TYPE_PARAMETER_SEPARATOR = ';';

function mediaTypeOf({ headers }: IncomingMessage): string | undefined {
	return headers['content-type']
		?.split(MEDIA_TYPE_PARAMETER_SEPARATOR)[0]
		.trim()
		.toLowerCase();
}

function isJsonBody(request: IncomingMessage): boolean {
	const mediaType = mediaTypeOf(request);
	return mediaType === undefined || JSON_MEDIA_TYPES.has(mediaType);
}

export function configureBodyParsers(app: NestExpressApplication): void {
	const server: Express = app.getHttpAdapter().getInstance();
	server.post(JOB_STATUS_PATH, json({ limit: JOB_STATUS_REQUEST_BODY_LIMIT }));
	server.put(
		CONNECTION_REPORT_PATH,
		json({ limit: CONNECTION_REPORT_ROUTE.requestBodyLimit })
	);
	server.post(EDGE_REPORT_PATHS, json({ limit: EDGE_REPORT_BODY_LIMIT }));
	server.all(
		PATCH_PATHS,
		json({ limit: SERVICE_PATCH_BODY_LIMIT, type: isJsonBody })
	);
	server.all(
		COMPOSE_FILE_PATHS,
		json({ limit: COMPOSE_FILE_BODY_LIMIT, type: isJsonBody })
	);
	server.all(MOUNT_PATHS, json({ limit: MOUNT_BODY_LIMIT, type: isJsonBody }));
	server.post(
		PROJECT_IMPORT_PATHS,
		json({ limit: PROJECT_IMPORT_BODY_LIMIT, type: isJsonBody })
	);
	server.post(
		DEPLOY_WEBHOOK_URL_PATH,
		raw({ limit: WEBHOOK_BODY_LIMIT, type: () => true })
	);
	const unparsed = new WeakSet<IncomingMessage>();
	server.post(UNPARSED_PATHS, (request, _response, next) => {
		unparsed.add(request);
		next();
	});
	app.useBodyParser('json', {
		limit: REQUEST_BODY_LIMIT,
		type: (request) => !unparsed.has(request) && isJsonBody(request),
	});
	app.useBodyParser('urlencoded', {
		limit: REQUEST_BODY_LIMIT,
		extended: true,
		type: (request) =>
			!unparsed.has(request) && mediaTypeOf(request) === FORM_MEDIA_TYPE,
	});
}
