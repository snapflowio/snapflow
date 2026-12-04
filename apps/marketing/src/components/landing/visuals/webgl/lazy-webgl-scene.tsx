/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Component,
	type ComponentProps,
	type ComponentType,
	type LazyExoticComponent,
	type ReactNode,
	Suspense,
	useCallback,
	useState,
	useSyncExternalStore,
} from 'react';
import { useInView } from '@/hooks/use-in-view';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { loadGateState } from '@/lib/load-gate';
import type {
	CoinFrameloop,
	UsdcCoinScene,
} from '../usdc-coin/usdc-coin-scene';
import { subscribeNothing, supportsWebgl2 } from './webgl-support';

type WebglSceneProps = ComponentProps<typeof UsdcCoinScene>;

type SceneErrorBoundaryProps = {
	children: ReactNode;
	onError: () => void;
};

class SceneErrorBoundary extends Component<
	SceneErrorBoundaryProps,
	{ failed: boolean }
> {
	override state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	override componentDidCatch() {
		this.props.onError();
	}

	override render() {
		return this.state.failed ? null : this.props.children;
	}
}

function sceneFrameloop(
	ready: boolean,
	visible: boolean,
	reducedMotion: boolean
): CoinFrameloop {
	if (!ready) return 'always';
	if (reducedMotion) return 'demand';
	return visible ? 'always' : 'never';
}

export function LazyWebglScene({
	scene: Scene,
	className,
}: {
	scene: LazyExoticComponent<ComponentType<WebglSceneProps>>;
	className: string;
}) {
	const { ref, visible } = useInView<HTMLDivElement>();
	const webgl = useSyncExternalStore<boolean | null>(
		subscribeNothing,
		supportsWebgl2,
		() => null
	);
	const reducedMotion = usePrefersReducedMotion();
	const [ready, setReady] = useState(false);
	const [failed, setFailed] = useState(false);
	const markReady = useCallback(() => setReady(true), []);
	const markFailed = useCallback(() => setFailed(true), []);
	return (
		<div
			ref={ref}
			className={className}
			aria-hidden="true"
			data-load-gate={loadGateState(ready || failed || webgl === false)}
		>
			<div className={`absolute inset-0 ${ready ? '' : 'invisible'}`}>
				{webgl && (
					<SceneErrorBoundary onError={markFailed}>
						<Suspense fallback={null}>
							<Scene
								frameloop={sceneFrameloop(ready, visible, reducedMotion)}
								animate={!reducedMotion}
								onReady={markReady}
							/>
						</Suspense>
					</SceneErrorBoundary>
				)}
			</div>
		</div>
	);
}
