/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type AnimationPlaybackControls, animate, inView } from 'motion';
import {
	MotionDuration,
	MotionEasing,
	readMotionEasing,
	readMotionSeconds,
} from '@/lib/motion-tokens';
import { POWER_ON } from './dither-style';

const REVEALED = 1;
const HIDDEN = 0;

export function startPowerOnReveal(
	target: Element,
	reducedMotion: boolean,
	onReveal: (reveal: number) => void
) {
	const emphasis = readMotionSeconds(MotionDuration.Emphasis);
	const ease = readMotionEasing(MotionEasing.Out);
	if (reducedMotion || emphasis === null || ease === null) {
		onReveal(REVEALED);
		return () => undefined;
	}
	onReveal(HIDDEN);
	let animation: AnimationPlaybackControls | null = null;
	const stopWatching = inView(
		target,
		() => {
			stopWatching();
			animation = animate(HIDDEN, REVEALED, {
				duration: emphasis * POWER_ON.emphasisSpans,
				ease,
				onUpdate: onReveal,
			});
		},
		{ amount: POWER_ON.visibleRatio }
	);
	return () => {
		stopWatching();
		animation?.stop();
	};
}
