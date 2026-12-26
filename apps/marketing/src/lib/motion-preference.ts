/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const STORAGE_KEY = 'snapflow-motion';
const PAUSED_VALUE = 'paused';
const CHANGE_EVENT = 'snapflow:motion-change';

function readPaused(): boolean {
	try {
		return localStorage.getItem(STORAGE_KEY) === PAUSED_VALUE;
	} catch {
		return false;
	}
}

function storePaused(paused: boolean): void {
	try {
		if (paused) localStorage.setItem(STORAGE_KEY, PAUSED_VALUE);
		else localStorage.removeItem(STORAGE_KEY);
	} catch (error) {
		reportError(error);
	}
}

let paused: boolean | undefined;

export function motionPaused(): boolean {
	paused ??= readPaused();
	return paused;
}

export function setMotionPaused(next: boolean): void {
	paused = next;
	storePaused(next);
	window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function motionStopped(): boolean {
	return window.matchMedia(REDUCED_MOTION_QUERY).matches || motionPaused();
}

export function onMotionChange(listener: () => void): () => void {
	const query = window.matchMedia(REDUCED_MOTION_QUERY);
	query.addEventListener('change', listener);
	window.addEventListener(CHANGE_EVENT, listener);
	return () => {
		query.removeEventListener('change', listener);
		window.removeEventListener(CHANGE_EVENT, listener);
	};
}
