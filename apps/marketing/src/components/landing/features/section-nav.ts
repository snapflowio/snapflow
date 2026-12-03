/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const NAV_SELECTOR = '[data-features-nav]';
const LINK_SELECTOR = '[data-features-link]';
const PANEL_ATTRIBUTE = 'data-features-panel';
const ACTIVE_ATTRIBUTE = 'data-active';
const SPY_MARGIN = '-20% 0px -60% 0px';
const SETTLE_MS = 120;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const SCROLL_KEYS = new Set([
	'ArrowUp',
	'ArrowDown',
	'PageUp',
	'PageDown',
	'Home',
	'End',
	' ',
]);

export function mountSectionNav() {
	const nav = document.querySelector<HTMLElement>(NAV_SELECTOR);
	if (!nav) return;
	const links = [...nav.querySelectorAll<HTMLAnchorElement>(LINK_SELECTOR)];
	const panels = links
		.map((link) =>
			document.querySelector<HTMLElement>(
				`[${PANEL_ATTRIBUTE}="${CSS.escape(link.hash.slice(1))}"]`
			)
		)
		.filter((panel) => panel !== null);
	const visible = new Set<string>();
	let spied = panels[0]?.id ?? '';
	let chosen: string | null = null;
	let settle = 0;

	function render() {
		const active = chosen ?? spied;
		for (const link of links) {
			const current = link.hash.slice(1) === active;
			link.toggleAttribute(ACTIVE_ATTRIBUTE, current);
			if (current) link.setAttribute('aria-current', 'true');
			else link.removeAttribute('aria-current');
		}
	}

	const observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (entry.isIntersecting) visible.add(entry.target.id);
				else visible.delete(entry.target.id);
			}
			const last = panels.findLast((panel) => visible.has(panel.id));
			if (last) spied = last.id;
			render();
		},
		{ rootMargin: SPY_MARGIN }
	);
	for (const panel of panels) observer.observe(panel);

	function release() {
		chosen = null;
		window.removeEventListener('scroll', onScroll);
		window.removeEventListener('wheel', interrupt);
		window.removeEventListener('touchstart', interrupt);
		window.removeEventListener('keydown', interrupt);
		window.clearTimeout(settle);
		render();
	}

	function onScroll() {
		window.clearTimeout(settle);
		settle = window.setTimeout(release, SETTLE_MS);
	}

	function interrupt(event: Event) {
		if (event instanceof KeyboardEvent && !SCROLL_KEYS.has(event.key)) return;
		window.scrollTo({ top: window.scrollY, behavior: 'instant' });
		release();
	}

	for (const link of links) {
		link.addEventListener('click', (event) => {
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
				return;
			}
			const panel = panels.find(
				(candidate) => `#${candidate.id}` === link.hash
			);
			if (!panel) return;
			event.preventDefault();
			panel.scrollIntoView({
				behavior: window.matchMedia(REDUCED_MOTION_QUERY).matches
					? 'auto'
					: 'smooth',
				block: 'start',
			});
			history.replaceState(history.state, '', link.hash);
			release();
			chosen = panel.id;
			render();
			onScroll();
			const passive = { passive: true };
			window.addEventListener('scroll', onScroll, passive);
			window.addEventListener('wheel', interrupt, passive);
			window.addEventListener('touchstart', interrupt, passive);
			window.addEventListener('keydown', interrupt, passive);
		});
	}
	render();
}
