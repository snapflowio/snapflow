/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ShaderView } from '../stage/shader-view';
import type { StageSceneProps } from '../stage/stage-context';
import { STILL_FRAME_SECONDS } from './quiet-dither-config';
import { quietDitherFragmentShader } from './quiet-dither-shader';

export function QuietDither({ track }: StageSceneProps) {
	return (
		<ShaderView
			track={track}
			fragmentShader={quietDitherFragmentShader}
			stillFrameSeconds={STILL_FRAME_SECONDS}
		/>
	);
}
