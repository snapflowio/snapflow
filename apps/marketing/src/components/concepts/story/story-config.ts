/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const STORY = {
	chapterScrollSvh: 130,
	curtainWindow: 0.26,
	textFadeWindow: 0.2,
	textTravelPx: 72,
	preloadAhead: 0.45,
	reducedMotionQuery: '(prefers-reduced-motion: reduce)',
} as const;

export const STORY_SELECTOR = {
	root: '[data-story]',
	chapter: '[data-story-chapter]',
	scene: '[data-story-scene]',
	curtain: '[data-story-curtain]',
	shelf: '[data-story-shelf]',
	railFill: '[data-story-rail-fill]',
	rail: '[data-story-rail]',
	slabFallback: '[data-story-slab-fallback]',
} as const;

export const STORY_SCENE_STATE = {
	attribute: 'data-state',
	active: 'active',
	preload: 'preload',
	idle: 'idle',
	slab: 'slab',
	curtainReady: 'data-curtain-ready',
	railVisible: 'data-visible',
} as const;

export const CURTAIN = {
	spread: 0.32,
	overshoot: 0.12,
	noiseScale: 2.6,
	noiseAmount: 0.16,
	edgeGain: 3.2,
	shelfFalloff: 0.16,
	shelfPadding: 1.25,
	phaseCovered: 1,
	phaseCleared: 2,
} as const;

export const CURTAIN_COLOR_TOKEN = {
	ink: '--bg',
	slab: '--brand-accent',
} as const;

export const CURTAIN_EDGE_TOKEN = {
	ink: '--dither-3',
	slab: '--dither-2',
} as const;
