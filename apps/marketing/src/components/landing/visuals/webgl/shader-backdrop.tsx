/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { loadGateState } from '@/lib/load-gate';
import { observeVisibility } from './observe-visibility';
import { type CellScene, createScenePlayer } from './scene-player';

type ShaderBackdropProps = {
	className: string;
	stillSeconds: number;
	createScene: (
		canvas: HTMLCanvasElement,
		reducedMotion: boolean
	) => CellScene | null;
};

export function ShaderBackdrop({
	className,
	stillSeconds,
	createScene,
}: ShaderBackdropProps) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [webglUnavailable, setWebglUnavailable] = useState(false);
	const [drawn, setDrawn] = useState(false);
	const reducedMotion = usePrefersReducedMotion();

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const scene = createScene(canvas, reducedMotion);
		if (!scene) {
			setWebglUnavailable(true);
			return;
		}
		const player = createScenePlayer(canvas, scene, {
			stillSeconds,
			onFirstRender: () => setDrawn(true),
		});
		if (reducedMotion) {
			player.still();
			return player.dispose;
		}
		const stopObserving = observeVisibility(
			canvas.closest('section') ?? canvas,
			(visible) => (visible ? player.play() : player.pause())
		);
		return () => {
			stopObserving();
			player.dispose();
		};
	}, [createScene, reducedMotion, stillSeconds]);

	return (
		<div
			className={className}
			aria-hidden="true"
			data-load-gate={loadGateState(drawn || webglUnavailable)}
		>
			{webglUnavailable ? null : (
				<canvas
					ref={canvasRef}
					className={`absolute inset-0 size-full transition-opacity duration-500 ease-[cubic-bezier(.25,1,.5,1)] [image-rendering:pixelated] motion-reduce:transition-none ${drawn ? 'opacity-100' : 'opacity-0'}`}
				/>
			)}
		</div>
	);
}
