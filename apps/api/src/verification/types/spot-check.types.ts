/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BenchmarkShapeValues } from './benchmark.types';

export interface ToolboxCommand {
	command: string;
	envs: Record<string, string>;
}

export interface SpotCheckChallenge {
	id: string;
	nonce: string;
	shape: BenchmarkShapeValues;
	issuedAt: Date;
	expiresAt: Date;
}

interface SpotCheckFile {
	path: string;
	content: Blob;
}

export interface SpotCheckFiles {
	tool: SpotCheckFile;
	gpuHelper: SpotCheckFile | null;
}
