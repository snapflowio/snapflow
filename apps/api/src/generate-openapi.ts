/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as fs from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { ApiAppModule } from './app.module';
import { HOSTED_API_SERVER_URL } from './common/constants/openapi.constants';
import { createOpenApiDocument } from './http/config/openapi.config';

const GENERATION_TIMEOUT_MILLISECONDS = 30_000;
const OPENAPI_DOCUMENT_PATH = './apps/api/openapi.json';

async function generateOpenAPI() {
	try {
		const app = await NestFactory.create(ApiAppModule, {
			logger: ['error'],
			preview: true,
		});

		const document = createOpenApiDocument(app, {
			serverUrl: HOSTED_API_SERVER_URL,
		});
		fs.writeFileSync(
			OPENAPI_DOCUMENT_PATH,
			`${JSON.stringify(document, null, 2)}\n`
		);

		await app.close();
		console.log('OpenAPI specification generated successfully!');
		clearTimeout(timeout);
		process.exit(0);
	} catch (error) {
		console.error('Failed to generate OpenAPI specification:', error);
		clearTimeout(timeout);
		process.exit(1);
	}
}

const timeout = setTimeout(() => {
	console.error('Generation timed out after 30 seconds');
	process.exit(1);
}, GENERATION_TIMEOUT_MILLISECONDS);

process.on('exit', () => {
	clearTimeout(timeout);
});

await generateOpenAPI();
