/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PerformanceMonitor, View } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
	Component,
	type ReactNode,
	Suspense,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { cellPixelRatio } from '../webgl/dither-cell';
import {
	createStageUniforms,
	markStageReady,
	StageContext,
	stageSeconds,
	useStage,
} from './stage-context';
import { STAGE_SCENES, type StageTrack } from './stage-registry';

const CELL_GROWTH = {
	initial: 1,
	factor: 1.5,
	max: 2,
} as const;

type StageTracksProps = {
	tracks: readonly StageTrack[];
};

function StageDriver({ tracks }: StageTracksProps) {
	const { time, reducedMotion } = useStage();
	const invalidate = useThree((state) => state.invalidate);
	const onScreen = useRef(new Set<Element>());

	useEffect(() => {
		const visible = onScreen.current;
		const redraw = () => invalidate();
		const observer = new IntersectionObserver((entries) => {
			for (const entry of entries) {
				if (entry.isIntersecting) visible.add(entry.target);
				else visible.delete(entry.target);
			}
			redraw();
		});
		for (const track of tracks) observer.observe(track.element);
		window.addEventListener('scroll', redraw, { passive: true });
		document.addEventListener('visibilitychange', redraw);
		return () => {
			observer.disconnect();
			visible.clear();
			window.removeEventListener('scroll', redraw);
			document.removeEventListener('visibilitychange', redraw);
		};
	}, [tracks, invalidate]);

	useFrame((state) => {
		state.gl.clear();
		if (reducedMotion || document.hidden || onScreen.current.size === 0) {
			return;
		}
		time.value = stageSeconds();
		state.invalidate();
	});

	return null;
}

function StageTrackView({ track }: { track: StageTrack }) {
	const Scene = STAGE_SCENES[track.scene];
	const ref = useMemo(() => ({ current: track.element }), [track.element]);
	return (
		<View track={ref}>
			<Suspense fallback={null}>
				<Scene track={track.element} />
			</Suspense>
		</View>
	);
}

class StageBoundary extends Component<
	StageTracksProps & { children: ReactNode },
	{ failed: boolean }
> {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch() {
		for (const track of this.props.tracks) markStageReady(track.element);
	}

	render() {
		return this.state.failed ? null : this.props.children;
	}
}

export function StageCanvas({ tracks }: StageTracksProps) {
	const reducedMotion = usePrefersReducedMotion();
	const [growth, setGrowth] = useState<number>(CELL_GROWTH.initial);
	const uniforms = useMemo(createStageUniforms, []);
	const stage = useMemo(
		() => ({ ...uniforms, reducedMotion }),
		[uniforms, reducedMotion]
	);
	const coarsen = useCallback(
		() =>
			setGrowth((current) =>
				Math.min(current * CELL_GROWTH.factor, CELL_GROWTH.max)
			),
		[]
	);

	return (
		<div className="pointer-events-none fixed inset-0 -z-1" aria-hidden="true">
			<StageBoundary tracks={tracks}>
				<Canvas
					frameloop="demand"
					dpr={cellPixelRatio(growth)}
					className="[image-rendering:pixelated]"
					gl={{
						alpha: true,
						antialias: false,
						powerPreference: 'high-performance',
					}}
					onCreated={({ gl }) => gl.setClearColor(0, 0)}
				>
					<StageContext value={stage}>
						<StageDriver tracks={tracks} />
						{reducedMotion ? null : <PerformanceMonitor onDecline={coarsen} />}
						{tracks.map((track) => (
							<StageTrackView key={track.order} track={track} />
						))}
					</StageContext>
				</Canvas>
			</StageBoundary>
		</div>
	);
}
