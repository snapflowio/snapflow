/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolve } from 'node:path';
import { defineConfig } from 'tsdown';

function librarySource(path: string): string[] {
	return [resolve(import.meta.dirname, '..', path)];
}

export default defineConfig({
	entry: {
		index: 'src/index.ts',
		'core/retrying-fetch': 'src/core/retrying-fetch.ts',
	},
	outDir: '../../dist/libs/sdk-typescript',
	platform: 'neutral',
	target: 'es2022',
	fixedExtension: false,
	sourcemap: true,
	dts: {
		compilerOptions: {
			paths: {
				'@snapflow/api-client': librarySource('api-client/src/index.ts'),
				'@snapflow/api-client/client': librarySource(
					'api-client/src/client/index.ts'
				),
				'@snapflow/api-client/types': librarySource(
					'api-client/src/types.gen.ts'
				),
				'@snapflow/toolbox-api-client': librarySource(
					'toolbox-api-client/src/index.ts'
				),
				'@snapflow/toolbox-api-client/client': librarySource(
					'toolbox-api-client/src/client/index.ts'
				),
				'@snapflow/contracts/escrow': librarySource(
					'contracts/src/escrow/index.ts'
				),
				'@snapflow/contracts/payouts': librarySource(
					'contracts/src/payouts/index.ts'
				),
				'@snapflow/contracts/safe': librarySource(
					'contracts/src/safe/index.ts'
				),
				'@snapflow/schemas/*': librarySource('schemas/src/*.ts'),
			},
		},
	},
	deps: { neverBundle: [/^node:/] },
});
