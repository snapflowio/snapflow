/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import {
	type AnimationOptions,
	animate,
	type DOMKeyframesDefinition,
} from 'motion';
import type { TransitionConfig } from 'svelte/transition';
import { MotionToken, motionSeconds } from '#lib/components/ui/motion.ts';

export const INSTANT = { duration: 0 } as const;

export function resizeDuration(): number {
	return motionSeconds(MotionToken.STANDARD);
}

export function motionOut(
	node: Element,
	keyframes: DOMKeyframesDefinition,
	transition: AnimationOptions & { duration: number }
): TransitionConfig {
	animate(node, keyframes, transition);
	return { duration: transition.duration * MILLISECONDS_PER_SECOND };
}
