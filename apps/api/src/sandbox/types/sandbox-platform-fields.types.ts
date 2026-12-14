/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Sandbox } from '../entities/sandbox.entity';

export type SandboxRuntimePreparation = (
	manager: EntityManager,
	sandbox: Sandbox
) => Promise<void>;

export type SandboxPlatformFields = Readonly<
	Pick<Sandbox, 'id' | 'labels' | 'entrypoint' | 'osUser'> & {
		sourceImage?: string;
		prepareRuntime?: SandboxRuntimePreparation;
	}
>;
