/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { useEffect, useRef, useState } from 'react';
import { DITHER_STYLE } from '@/components/landing/visuals/dither-style';
import { measureClearZone } from '@/components/landing/visuals/webgl/clear-zone';
import { startShaderScene } from '@/components/landing/visuals/webgl/shader-scene';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { loadGateState } from '@/lib/load-gate';
import {
	CLEAR_ZONE,
	PROBE,
	PROBE_FIELD_PALETTE,
	STILL_FRAME_SECONDS,
} from './probe-field-config';
import {
	probeFieldFragmentShader,
	probeFieldUniformNames,
} from './probe-field-shader';

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';
const MILLISECONDS_PER_SECOND = 1000;
const FULL_TURN = Math.PI * 2;

type Probe = {
	x: number;
	y: number;
	targetX: number;
	targetY: number;
	strength: number;
	lastInput: number;
	inside: boolean;
	width: number;
	height: number;
	lastSeconds: number | null;
};

function autopilot(probe: Probe, seconds: number) {
	probe.targetX =
		probe.width *
		(PROBE.autopilotCenterX +
			Math.sin(seconds * PROBE.autopilotSpeedX * FULL_TURN) *
				PROBE.autopilotSpanX);
	probe.targetY =
		probe.height *
		(PROBE.autopilotCenterY +
			Math.sin(seconds * PROBE.autopilotSpeedY * FULL_TURN) *
				PROBE.autopilotSpanY);
}

function advance(probe: Probe, seconds: number) {
	const frameSeconds = Math.min(
		Math.max(seconds - (probe.lastSeconds ?? seconds), 0),
		PROBE.maxFrameSeconds
	);
	probe.lastSeconds = seconds;
	const idle = !probe.inside && seconds - probe.lastInput > PROBE.idleSeconds;
	if (idle) autopilot(probe, seconds);
	const targetStrength = idle ? PROBE.autopilotStrength : 1;
	const follow = 1 - Math.exp(-frameSeconds * PROBE.followRate);
	const fade = 1 - Math.exp(-frameSeconds * PROBE.strengthRate);
	probe.x += (probe.targetX - probe.x) * follow;
	probe.y += (probe.targetY - probe.y) * follow;
	probe.strength += (targetStrength - probe.strength) * fade;
}

export function ProbeField() {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [webglUnavailable, setWebglUnavailable] = useState(false);
	const [drawn, setDrawn] = useState(false);
	const reducedMotion = usePrefersReducedMotion();

	useEffect(() => {
		const canvas = canvasRef.current;
		const section = canvas?.closest('section');
		if (!(canvas && section)) return;
		const probe: Probe = {
			x: 0,
			y: 0,
			targetX: 0,
			targetY: 0,
			strength: 0,
			lastInput: Number.NEGATIVE_INFINITY,
			inside: false,
			width: 0,
			height: 0,
			lastSeconds: null,
		};
		const finePointer = window.matchMedia(FINE_POINTER_QUERY).matches;

		const onMove = (event: PointerEvent) => {
			const bounds = canvas.getBoundingClientRect();
			if (bounds.width <= 0 || bounds.height <= 0) return;
			probe.targetX =
				((event.clientX - bounds.left) / bounds.width) * probe.width;
			probe.targetY =
				(1 - (event.clientY - bounds.top) / bounds.height) * probe.height;
			probe.inside = true;
			probe.lastInput = performance.now() / MILLISECONDS_PER_SECOND;
		};
		const onLeave = () => {
			probe.inside = false;
		};

		const scene = startShaderScene({
			canvas,
			fragmentShader: probeFieldFragmentShader,
			uniformNames: probeFieldUniformNames,
			palette: PROBE_FIELD_PALETTE,
			cellSize: DITHER_STYLE.cellSize,
			stillFrameSeconds: reducedMotion ? STILL_FRAME_SECONDS : null,
			onResize: (size, program) => {
				probe.width = size.width;
				probe.height = size.height;
				program.uniform4fv(
					'u_clear',
					measureClearZone(canvas, CLEAR_ZONE.selector, CLEAR_ZONE.padding)
				);
			},
			onFirstFrame: () => setDrawn(true),
			onFrame: (seconds, program) => {
				if (reducedMotion) {
					autopilot(probe, seconds);
					probe.x = probe.targetX;
					probe.y = probe.targetY;
					probe.strength = PROBE.autopilotStrength;
				} else {
					advance(probe, seconds);
				}
				program.uniform2f('u_pointer', probe.x, probe.y);
				program.uniform1f('u_strength', probe.strength);
			},
		});
		if (!scene) {
			setWebglUnavailable(true);
			return;
		}
		const interactive = finePointer && !reducedMotion;
		if (interactive) {
			section.addEventListener('pointermove', onMove);
			section.addEventListener('pointerleave', onLeave);
		}
		return () => {
			if (interactive) {
				section.removeEventListener('pointermove', onMove);
				section.removeEventListener('pointerleave', onLeave);
			}
			scene.dispose();
		};
	}, [reducedMotion]);

	return (
		<div
			className="pointer-events-none absolute inset-0 overflow-hidden bg-brand"
			aria-hidden="true"
			data-load-gate={loadGateState(drawn || webglUnavailable)}
		>
			{webglUnavailable ? null : (
				<canvas
					ref={canvasRef}
					className="absolute inset-0 size-full [image-rendering:pixelated]"
				/>
			)}
		</div>
	);
}
