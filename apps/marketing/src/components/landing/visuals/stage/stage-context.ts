/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createContext, useContext } from 'react';
import { LOAD_GATE_ATTRIBUTE, LOAD_GATE_READY } from '@/lib/load-gate';
import { readDitherPalette } from '../webgl/dither-palette';

const MILLISECONDS_PER_SECOND = 1000;

export function stageSeconds() {
	return performance.now() / MILLISECONDS_PER_SECOND;
}

export function createStageUniforms() {
	return {
		time: { value: stageSeconds() },
		palette: Object.fromEntries(
			Array.from(readDitherPalette(), ([uniform, value]) => [
				uniform,
				{ value },
			])
		),
	};
}

export type Stage = ReturnType<typeof createStageUniforms> & {
	reducedMotion: boolean;
};

export const StageContext = createContext<Stage | null>(null);

export function useStage() {
	const stage = useContext(StageContext);
	if (!stage) throw new Error('Stage scenes must render inside StageCanvas');
	return stage;
}

export type StageSceneProps = {
	track: HTMLElement;
};

export function markStageReady(track: Element) {
	if (track.getAttribute(LOAD_GATE_ATTRIBUTE) === LOAD_GATE_READY) return;
	track.setAttribute(LOAD_GATE_ATTRIBUTE, LOAD_GATE_READY);
}
