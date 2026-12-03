/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
	BufferAttribute,
	BufferGeometry,
	type IUniform,
	type Mesh,
	ShaderMaterial,
	Vector2,
	Vector4,
	type WebGLRenderer,
} from 'three';
import { startPowerOnReveal } from '../dither-reveal';
import { STAGE_VERTEX_SHADER } from '../webgl/glsl-chunks';
import {
	observeScrollProgress,
	ScrollProgressMode,
} from '../webgl/scroll-progress';
import {
	markStageReady,
	type StageSceneProps,
	useStage,
} from './stage-context';

const FULLSCREEN_TRIANGLE = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
const POSITION_COMPONENTS = 3;
const SQUARE_CORNER = 0;

const fullscreenTriangle = new BufferGeometry().setAttribute(
	'position',
	new BufferAttribute(FULLSCREEN_TRIANGLE, POSITION_COMPONENTS)
);

function readCornerRadius(track: HTMLElement) {
	const radius = Number.parseFloat(getComputedStyle(track).borderTopLeftRadius);
	return Number.isFinite(radius) ? radius : SQUARE_CORNER;
}

function createViewUniforms() {
	return {
		u_reveal: { value: 0 },
		u_progress: { value: 0 },
		u_resolution: { value: new Vector2() },
		u_viewOrigin: { value: new Vector2() },
		u_viewRadius: { value: SQUARE_CORNER },
	};
}

type ShaderViewProps = StageSceneProps & {
	fragmentShader: string;
	stillFrameSeconds: number;
	uniforms?: Record<string, IUniform>;
	progressMode?: ScrollProgressMode;
};

export function ShaderView({
	track,
	fragmentShader,
	stillFrameSeconds,
	uniforms,
	progressMode = ScrollProgressMode.Traverse,
}: ShaderViewProps) {
	const stage = useStage();
	const gl = useThree((state) => state.gl);
	const camera = useThree((state) => state.camera);
	const scene = useThree((state) => state.scene);
	const invalidate = useThree((state) => state.invalidate);
	const mesh = useRef<Mesh>(null);
	const [compiled, setCompiled] = useState(false);
	const view = useMemo(createViewUniforms, []);
	const viewport = useMemo(() => new Vector4(), []);
	const radius = useMemo(() => readCornerRadius(track), [track]);

	const material = useMemo(
		() =>
			new ShaderMaterial({
				vertexShader: STAGE_VERTEX_SHADER,
				fragmentShader,
				depthTest: false,
				depthWrite: false,
				uniforms: {
					...stage.palette,
					...uniforms,
					...view,
					u_time: stage.reducedMotion
						? { value: stillFrameSeconds }
						: stage.time,
				},
			}),
		[fragmentShader, uniforms, view, stage, stillFrameSeconds]
	);

	useEffect(() => () => material.dispose(), [material]);

	useEffect(() => {
		const target = mesh.current;
		if (!target) return;
		let mounted = true;
		const ready = () => {
			if (!mounted) return;
			setCompiled(true);
			invalidate();
		};
		gl.compileAsync(target, camera, scene).then(ready, ready);
		return () => {
			mounted = false;
		};
	}, [gl, camera, scene, material, invalidate]);

	useEffect(
		() =>
			startPowerOnReveal(track, stage.reducedMotion, (reveal) => {
				view.u_reveal.value = reveal;
				invalidate();
			}),
		[track, stage.reducedMotion, view, invalidate]
	);

	useEffect(() => {
		const progress = observeScrollProgress(
			track.closest('section') ?? track,
			progressMode,
			(value) => {
				view.u_progress.value = value;
				invalidate();
			}
		);
		return progress.dispose;
	}, [track, progressMode, view, invalidate]);

	const fitView = (renderer: WebGLRenderer) => {
		renderer.getCurrentViewport(viewport);
		view.u_viewOrigin.value.set(viewport.x, viewport.y);
		view.u_resolution.value.set(viewport.z, viewport.w);
		view.u_viewRadius.value = radius * renderer.getPixelRatio();
	};

	return (
		<mesh
			ref={mesh}
			geometry={fullscreenTriangle}
			material={material}
			frustumCulled={false}
			visible={compiled}
			onBeforeRender={fitView}
			onAfterRender={() => markStageReady(track)}
		/>
	);
}
