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

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import process from 'node:process';

const SUCCESS_EXIT_CODE = 0;

export async function runCommand(
	command: string,
	args: readonly string[],
	cwd: string,
	environment: Readonly<Record<string, string>> = {}
): Promise<void> {
	const child = spawn(command, args, {
		cwd,
		env: { ...process.env, ...environment },
		stdio: 'inherit',
	});
	const [code, signal] = (await once(child, 'exit')) as [
		number | null,
		NodeJS.Signals | null,
	];
	if (code !== SUCCESS_EXIT_CODE) {
		throw new Error(
			`${command} ${args.join(' ')} failed with ${signal ?? `exit code ${code}`}`
		);
	}
}
