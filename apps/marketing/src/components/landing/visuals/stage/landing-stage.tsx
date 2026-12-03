/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	lazy,
	Suspense,
	useEffect,
	useState,
	useSyncExternalStore,
} from 'react';
import { ISLAND_VISIBLE } from '@/lib/marketing-styles';
import { subscribeNothing, supportsWebgl } from '../webgl/webgl-support';
import { markStageReady } from './stage-context';
import { findStageTracks, type StageTrack } from './stage-registry';

const StageCanvas = lazy(() =>
	import('./stage-canvas').then((module) => ({
		default: module.StageCanvas,
	}))
);

export function LandingStage() {
	const webgl = useSyncExternalStore<boolean | null>(
		subscribeNothing,
		supportsWebgl,
		() => null
	);
	const [tracks, setTracks] = useState<StageTrack[]>([]);
	const [near, setNear] = useState(false);

	useEffect(() => setTracks(findStageTracks()), []);

	useEffect(() => {
		if (webgl !== false) return;
		for (const track of tracks) markStageReady(track.element);
	}, [webgl, tracks]);

	useEffect(() => {
		if (!webgl || tracks.length === 0) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) return;
				observer.disconnect();
				setNear(true);
			},
			{ rootMargin: ISLAND_VISIBLE.rootMargin }
		);
		for (const track of tracks) observer.observe(track.element);
		return () => observer.disconnect();
	}, [webgl, tracks]);

	return webgl && near ? (
		<Suspense fallback={null}>
			<StageCanvas tracks={tracks} />
		</Suspense>
	) : null;
}
