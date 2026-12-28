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

import { defineConfig } from 'tsdown';

export default defineConfig({
	entry: {
		'escrow/index': 'src/escrow/index.ts',
		'escrow/limits': 'src/escrow/limits.ts',
		'payouts/index': 'src/payouts/index.ts',
		'payouts/limits': 'src/payouts/limits.ts',
		'safe/index': 'src/safe/index.ts',
	},
	outDir: '../../dist/libs/contracts',
	platform: 'neutral',
	target: 'es2022',
	fixedExtension: false,
	sourcemap: true,
	dts: true,
});
