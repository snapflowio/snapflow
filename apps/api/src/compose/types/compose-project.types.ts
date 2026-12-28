/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PrepareComposeResult } from '../../machine/dto/contract/prepare-compose.dto';
import type { Service } from '../../service/entities/service.entity';
import type { WorkloadPodSource } from '../../workload/utils/runtime/workload-runtime-spec.util';
import type { Compose } from '../entities/compose.entity';
import type { ComposeConfig } from '../schemas/compose-config.schema';

export interface ComposeRecord {
	service: Service;
	compose: Compose;
}

export interface ComposeProject
	extends Pick<PrepareComposeResult, 'sourceRoot' | 'sources' | 'warnings'> {
	config: ComposeConfig;
	filesImageDigest: string | undefined;
}

export interface MappedComposePod {
	pod: WorkloadPodSource;
	env: Record<string, string>;
	buildSecrets: ReadonlyMap<string, Readonly<Record<string, string>>>;
	warnings: readonly string[];
}
