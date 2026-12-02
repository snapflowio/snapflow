/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DitherCanvas } from '../dither-canvas';
import {
	MACHINE_FIELD_PALETTE,
	STILL_FRAME_SECONDS,
} from './machine-field-config';
import { machineFieldFragmentShader } from './machine-field-shader';

export function MachineField() {
	return (
		<DitherCanvas
			fragmentShader={machineFieldFragmentShader}
			palette={MACHINE_FIELD_PALETTE}
			stillFrameSeconds={STILL_FRAME_SECONDS}
		/>
	);
}
