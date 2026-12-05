/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { decodeSandboxSpec } from '../../../machine/utils/proto/sandbox-runtime-spec.util';
import { PlacementKind } from '../../../marketplace/enums/placement-kind.enum';
import { RELOCATABLE_CREATE_SOURCES } from '../../constants/sandbox-state-machine.constants';
import type { Sandbox } from '../../entities/sandbox.entity';

type RelocatableSandbox = Pick<
	Sandbox,
	'runtimeSpec' | 'placementKind' | 'linkedSandboxId'
>;

export function createRelocatable(sandbox: RelocatableSandbox): boolean {
	return (
		sandbox.runtimeSpec !== null &&
		sandbox.placementKind !== PlacementKind.PINNED &&
		!sandbox.linkedSandboxId &&
		RELOCATABLE_CREATE_SOURCES.has(
			decodeSandboxSpec(sandbox.runtimeSpec).source.case
		)
	);
}
