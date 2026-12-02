/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CURTAIN,
	STORY,
	STORY_SCENE_STATE,
	STORY_SELECTOR,
} from './story-config';
import { type CurtainFrame, startStoryCurtain } from './story-curtain';

const HALF = 0.5;
const PROGRESS_EPSILON = 1e-4;
const SHELF_COMPONENTS = 4;

type Chapter = {
	element: HTMLElement;
	slab: boolean;
	shelf: HTMLElement | null;
	opacity: number;
};

function clamp(value: number, min: number, max: number) {
	return Math.min(Math.max(value, min), max);
}

function curtainPhase(distance: number, slabBefore: boolean, reduced: boolean) {
	if (slabBefore && distance < 0) return CURTAIN.phaseCovered;
	if (reduced) return 0;
	return clamp(
		distance / STORY.curtainWindow + CURTAIN.phaseCovered,
		0,
		CURTAIN.phaseCleared
	);
}

function sceneIndex(scene: HTMLElement) {
	return Number(scene.dataset.storyScene);
}

function measureShelf(
	target: HTMLElement,
	canvas: HTMLCanvasElement,
	into: Float32Array
) {
	const field = canvas.getBoundingClientRect();
	const text = target.getBoundingClientRect();
	if (field.width <= 0 || field.height <= 0) return;
	into[0] = (text.left + text.width * HALF - field.left) / field.width;
	into[1] = 1 - (text.top + text.height * HALF - field.top) / field.height;
	into[2] = ((text.width * HALF) / field.width) * CURTAIN.shelfPadding;
	into[3] = ((text.height * HALF) / field.height) * CURTAIN.shelfPadding;
}

export function startStoryScroll(root: HTMLElement) {
	const stage = root.firstElementChild;
	const canvas = root.querySelector<HTMLCanvasElement>(STORY_SELECTOR.curtain);
	const rail = root.querySelector<HTMLElement>(STORY_SELECTOR.rail);
	const slabFallback = root.querySelector<HTMLElement>(
		STORY_SELECTOR.slabFallback
	);
	const fills = Array.from(
		root.querySelectorAll<HTMLElement>(STORY_SELECTOR.railFill)
	);
	const scenes = Array.from(
		root.querySelectorAll<HTMLElement>(STORY_SELECTOR.scene)
	);
	const chapters: Chapter[] = Array.from(
		root.querySelectorAll<HTMLElement>(STORY_SELECTOR.chapter),
		(element) => ({
			element,
			slab: element.dataset.storyChapter === STORY_SCENE_STATE.slab,
			shelf: element.querySelector<HTMLElement>(STORY_SELECTOR.shelf),
			opacity: Number.NaN,
		})
	);
	if (!(stage instanceof HTMLElement) || chapters.length === 0) return null;
	const lastChapter = chapters.length - 1;
	const reducedMotion = window.matchMedia(STORY.reducedMotionQuery);
	const curtain = canvas ? startStoryCurtain(canvas) : null;
	const frame: CurtainFrame = {
		phase: CURTAIN.phaseCovered,
		color: 'slab',
		shelf: new Float32Array(SHELF_COMPONENTS),
		shelfStrength: 0,
	};
	root.toggleAttribute(STORY_SCENE_STATE.curtainReady, curtain !== null);

	const progress = () => {
		const travel = root.offsetHeight - stage.offsetHeight;
		if (travel <= 0) return 0;
		const fraction = clamp(-root.getBoundingClientRect().top / travel, 0, 1);
		return clamp(
			fraction * chapters.length,
			0,
			chapters.length - PROGRESS_EPSILON
		);
	};

	const chapterOpacity = (
		index: number,
		position: number,
		reduced: boolean
	) => {
		if (reduced) return index === Math.floor(position) ? 1 : 0;
		const local = position - index;
		const margin = STORY.curtainWindow * HALF;
		const fadeIn =
			index === 0 ? 1 : clamp((local - margin) / STORY.textFadeWindow, 0, 1);
		const fadeOut =
			index === lastChapter
				? 1
				: clamp((1 - margin - local) / STORY.textFadeWindow, 0, 1);
		return Math.min(fadeIn, fadeOut);
	};

	const chapterTravel = (index: number, position: number, reduced: boolean) => {
		if (reduced) return 0;
		const local = clamp(position - index, 0, 1);
		const anchor = index === 0 ? 0 : HALF;
		return (anchor - local) * STORY.textTravelPx;
	};

	const updateCurtain = (
		position: number,
		active: number,
		reduced: boolean
	) => {
		if (!(curtain && canvas)) return;
		const boundary = clamp(Math.round(position), 1, Math.max(lastChapter, 1));
		const slabBefore = chapters[boundary - 1]?.slab ?? false;
		frame.phase = curtainPhase(position - boundary, slabBefore, reduced);
		frame.color = slabBefore ? 'slab' : 'ink';
		const chapter = chapters[active];
		frame.shelfStrength = chapter?.shelf ? chapter.opacity : 0;
		if (chapter?.shelf) measureShelf(chapter.shelf, canvas, frame.shelf);
		curtain.draw(frame);
	};

	let scheduled = 0;
	const update = () => {
		scheduled = 0;
		const reduced = reducedMotion.matches;
		const position = progress();
		const active = clamp(Math.floor(position), 0, lastChapter);
		chapters.forEach((chapter, index) => {
			const opacity = chapterOpacity(index, position, reduced);
			chapter.opacity = opacity;
			chapter.element.style.opacity = String(opacity);
			chapter.element.style.translate = `0 ${chapterTravel(index, position, reduced)}px`;
			chapter.element.style.visibility = opacity > 0 ? 'visible' : 'hidden';
		});
		for (const scene of scenes) {
			const index = sceneIndex(scene);
			const preload =
				index === active + 1 && position > active + 1 - STORY.preloadAhead;
			let state: string = STORY_SCENE_STATE.idle;
			if (index === active) state = STORY_SCENE_STATE.active;
			else if (preload) state = STORY_SCENE_STATE.preload;
			if (scene.getAttribute(STORY_SCENE_STATE.attribute) !== state) {
				scene.setAttribute(STORY_SCENE_STATE.attribute, state);
			}
		}
		fills.forEach((fill, index) => {
			fill.style.scale = `1 ${clamp(position - index - 1, 0, 1)}`;
		});
		rail?.toggleAttribute(STORY_SCENE_STATE.railVisible, active > 0);
		if (slabFallback) slabFallback.hidden = curtain !== null || active > 0;
		updateCurtain(position, active, reduced);
	};

	const schedule = () => {
		if (!scheduled) scheduled = requestAnimationFrame(update);
	};
	window.addEventListener('scroll', schedule, { passive: true });
	window.addEventListener('resize', schedule);
	reducedMotion.addEventListener('change', schedule);
	update();

	return () => {
		cancelAnimationFrame(scheduled);
		window.removeEventListener('scroll', schedule);
		window.removeEventListener('resize', schedule);
		reducedMotion.removeEventListener('change', schedule);
		curtain?.dispose();
	};
}
