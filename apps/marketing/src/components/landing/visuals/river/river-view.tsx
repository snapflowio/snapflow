/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { ShaderView } from '../stage/shader-view';
import {
	type StageSceneProps,
	stageSeconds,
	useStage,
} from '../stage/stage-context';
import { createRippleField, type Projection } from './ripple-field';
import {
	CLIFF_BASE_BELOW_HORIZON,
	DEFAULT_HORIZON,
	RIPPLE,
	SCENE,
	STILL_FRAME_SECONDS,
	WATERFALL_FOOT_ATTRIBUTE,
} from './river-config';
import { riverFragmentShader } from './river-shader';

const MILLISECONDS_PER_SECOND = 1000;

function measureHorizon(trackBounds: DOMRect, foot: Element | null) {
	if (!foot) return DEFAULT_HORIZON;
	const footBounds = foot.getBoundingClientRect();
	const footCenter = footBounds.top + footBounds.height / 2;
	const footHeight = 1 - (footCenter - trackBounds.top) / trackBounds.height;
	return footHeight + CLIFF_BASE_BELOW_HORIZON;
}

export function RiverView({ track }: StageSceneProps) {
	const { reducedMotion } = useStage();
	const invalidate = useThree((state) => state.invalidate);
	const ripples = useMemo(createRippleField, []);
	const projection = useMemo<Projection>(
		() => ({ horizon: DEFAULT_HORIZON, aspect: 1 }),
		[]
	);
	const uniforms = useMemo(
		() => ({
			u_horizon: { value: DEFAULT_HORIZON },
			u_ripples: { value: ripples.data },
		}),
		[ripples]
	);
	const lastAmbientSeconds = useRef(0);
	const section = track.closest('section');

	useEffect(() => {
		const foot =
			section?.querySelector(`[${WATERFALL_FOOT_ATTRIBUTE}]`) ?? null;
		const measure = () => {
			const bounds = track.getBoundingClientRect();
			if (bounds.height <= 0) return;
			projection.horizon = measureHorizon(bounds, foot);
			projection.aspect = Math.max(
				bounds.width / bounds.height,
				SCENE.minimumAspect
			);
			uniforms.u_horizon.value = projection.horizon;
			invalidate();
		};
		const observer = new ResizeObserver(measure);
		observer.observe(track);
		return () => observer.disconnect();
	}, [track, section, projection, uniforms, invalidate]);

	useEffect(() => {
		if (reducedMotion || !section) return;
		const onPointerDown = (event: PointerEvent) => {
			const bounds = track.getBoundingClientRect();
			ripples.addAtScreen(
				{
					x: (event.clientX - bounds.left) / bounds.width,
					y: 1 - (event.clientY - bounds.top) / bounds.height,
				},
				projection,
				stageSeconds(),
				RIPPLE.clickStrength
			);
			invalidate();
		};
		section.addEventListener('pointerdown', onPointerDown);
		return () => section.removeEventListener('pointerdown', onPointerDown);
	}, [reducedMotion, section, track, ripples, projection, invalidate]);

	useFrame(() => {
		if (reducedMotion) return;
		const seconds = stageSeconds();
		if (
			(seconds - lastAmbientSeconds.current) * MILLISECONDS_PER_SECOND <
			RIPPLE.ambientIntervalMs
		) {
			return;
		}
		lastAmbientSeconds.current = seconds;
		ripples.addAmbient(seconds);
	});

	return (
		<ShaderView
			track={track}
			fragmentShader={riverFragmentShader}
			stillFrameSeconds={STILL_FRAME_SECONDS}
			uniforms={uniforms}
		/>
	);
}
