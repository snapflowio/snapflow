/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const StageScene = {
	Ring: 'ring',
	Grid: 'grid',
	Flow: 'flow',
	Code: 'code',
} as const;

export type StageScene = (typeof StageScene)[keyof typeof StageScene];

export const STAGE = {
	width: 699,
	height: 540,
	pixelRatio: 2,
	maxFrameMs: 64,
} as const;

export const STAGE_CENTER = {
	x: STAGE.width / 2,
	y: STAGE.height / 2,
} as const;

export const MS_PER_SECOND = 1000;

export const Ease = {
	Smooth: 'smooth',
	Decelerate: 'decelerate',
} as const;

export type Ease = (typeof Ease)[keyof typeof Ease];

export const MOTION = {
	typeMs: 42,
	clickSpeed: 1.75,
	pressMs: 160,
	clickMs: 560,
	pulsePeak: 0.2,
	bisectionSteps: 24,
	pointerRiseMs: 90,
	pointerFallMs: 260,
	waveStartMs: 160,
	waveEndMs: 1650,
	waveCellMs: 650,
} as const;

export const LIGHT = {
	peakMin: 0.6,
	peakRange: 0.4,
	darkStartChance: 0.22,
	durationMin: 0.8,
	durationRange: 0.5,
	offChance: 0.35,
	targetMin: 0.4,
	targetRange: 0.6,
	firstHoldMin: 300,
	firstHoldRange: 2800,
	holdRange: 1800,
	settleMs: 180,
	relightBelow: 0.15,
	relightMin: 0.45,
	relightRange: 0.55,
	laterOffChance: 0.42,
	laterMin: 0.35,
	laterRange: 0.65,
	transitionMin: 0.85,
	transitionRange: 0.85,
} as const;

export const SPREAD = {
	durationMs: 1500,
	cellFadeMs: 300,
	activeCells: 32,
	idlePace: 0.8,
	ease: Ease.Decelerate,
} as const;

export const RING = {
	executionPauseMs: 450,
	holdMs: 200,
	enterSpeed: 1.4,
	enterMs: 1700,
	enterStaggerMs: 135,
	enterFromX: 410,
	fadeInFactor: 5,
	bounce: 100,
	floatAmount: 3,
	floatX: 1.8,
	floatY: 2.6,
	floatPeriodX: 1450,
	floatStepX: 63,
	floatPhaseX: 1.7,
	floatPeriodY: 1100,
	floatStepY: 71,
	floatPhaseY: 2.1,
	magnetStrength: 2,
	magnetScale: 0.12,
	magnetRadius: 140,
	settleMs: 180,
	hoverPace: 0.8,
	highlightSpeed: 0.5,
	highlightMs: 940,
	highlightSpanMs: 540,
	highlightCellMs: 400,
	highlightBoost: 1.35,
	retypePauseMs: 150,
	enterTransition: '400ms',
	slots: [
		[0.78, -194],
		[114.5, -156.42],
		[184.42, -59.17],
		[183.83, 60.6],
		[112.95, 157.15],
		[-1.15, 193.6],
		[-114.87, 156.02],
		[-184.79, 58.77],
		[-184.2, -61],
		[-113.32, -157.55],
	],
	machineSlots: [0, 9, 8, 7, 6, 5],
	capabilitySlots: [1, 2, 3, 4],
	offscreenX: -600,
} as const;

export const GRID = {
	executionPauseMs: 400,
	columns: 22,
	rows: 17,
	originX: 24.5,
	originY: 20,
	pitch: 30,
	cell: 19,
	radius: 3.5,
	centerColumn: 10.5,
	centerRow: 8,
	waveReach: [315, 240],
	spreadReach: 13.2,
	shapeA: 0.16,
	shapeB: 0.12,
	shapeFreqA: 3,
	shapeFreqB: 5,
	shapePhaseA: 0.7,
	shapePhaseB: -1.2,
	jitterBias: 0.35,
	jitter: 0.24,
	litFill: 0.34,
	waveFill: 0.24,
	idleStroke: 0.05,
	litStroke: 0.72,
	baseFill: 0.03,
	cover: { x: 230, y: 225, width: 239, height: 90, radius: 10 },
	hidden: [
		{ left: 230, right: 469, top: 235, bottom: 305 },
		{ left: 240, right: 459, top: 225, bottom: 315 },
	],
	cellMargin: 2,
	cellBox: 22,
	nameLength: 8,
} as const;

export const FLOW = {
	colorStart: 0.2,
	speed: 500,
	activity: 1.5,
	spacingMs: 400,
	rays: 3,
	fadeMs: 1700,
	startMs: 450,
	gapMs: 450,
	firstRouteGapMs: 250,
	returnGapMs: 1000,
	activitySettleMs: 200,
	trailSegments: 28,
	trailLength: 58,
	trailShare: 0.65,
	trailOverlap: 1.15,
	trailTail: 2.4,
	trailFalloff: 1.7,
	lineWidth: 1.5,
	glow: 5,
	glowAlpha: 0.45,
	cardRadius: 10,
	cardShadowBlur: 32,
	cardShadowY: 2,
	cardStroke: 0.1,
	baseFill: 0.03,
	connectorStroke: 0.15,
	tickWidth: 2,
	tickLength: 12,
	cards: {
		hosts: { x: 106, y: 64, width: 154, height: 170 },
		machines: { x: 284, y: 96, width: 282, height: 138 },
		sandboxes: { x: 200, y: 258, width: 366, height: 186 },
	},
	labels: {
		hosts: [139, 95],
		machines: [317, 127],
		sandboxes: [233, 289],
	},
	ranges: { hosts: [3, 9], machines: [3, 12], sandboxes: [7, 40] },
	hosts: {
		columns: 3,
		count: 9,
		pitch: 32,
		originX: 138,
		originY: 120,
		size: 26,
		radius: 2.5,
		order: [0, 4, 6, 1, 8, 3, 2, 5, 7],
		shimmerPeriod: 510,
		shimmerStep: 47,
		shimmerPhase: 2.399,
		shimmerBias: 0.45,
		shimmerRange: 1.45,
		baseFill: 0.1,
		fill: 0.2,
		activeFill: 0.22,
		strokeDrop: 0.7,
	},
	machines: {
		columns: 7,
		count: 14,
		pitch: 32,
		originX: 317,
		originY: 153,
		width: 24,
		height: 25.07,
	},
	sandboxes: {
		columns: 11,
		count: 44,
		pitch: 28,
		originX: 233,
		originY: 315,
		size: 20,
		radius: 2.5,
		litFill: 0.1,
	},
	routes: [
		{
			from: 'hosts',
			to: 'machines',
			lanes: [
				[
					[260, 149],
					[284, 149],
				],
				[
					[260, 181],
					[284, 181],
				],
			],
		},
		{
			from: 'machines',
			to: 'sandboxes',
			lanes: [
				[
					[566, 165],
					[610, 165],
					[610, 409],
					[566, 409],
				],
			],
		},
		{
			from: 'sandboxes',
			to: 'hosts',
			lanes: [
				[
					[200, 409],
					[178.9, 409],
					[144, 374.6],
					[144, 234],
				],
			],
		},
	],
	connectors: [
		[
			[259, 149],
			[285, 149],
		],
		[
			[259, 181],
			[285, 181],
		],
		[
			[144, 234],
			[144, 374.58],
			[178.17, 408.71],
			[200.93, 409],
		],
		[
			[411, 165],
			[610, 165],
			[610, 409],
			[544.74, 409],
		],
	],
	verticalTicks: [
		[261, 149],
		[283, 149],
		[261, 181],
		[283, 181],
		[199, 409],
		[567, 409],
		[567, 165],
	],
	horizontalTicks: [[144, 235]],
} as const;

export const CODE = {
	executionPauseMs: 400,
	columns: 20,
	count: 300,
	originX: 24,
	originY: 20,
	pitchX: 33,
	pitchY: 34,
	hexWidth: 24,
	hexHeight: 25.07,
	hexInset: 0.536,
	center: [200.758, 269.258],
	cover: { left: 55, top: 118, right: 347, bottom: 421 },
	cellBounds: { left: 2, top: 3, right: 26, bottom: 28 },
	lineSpeedMs: 260,
	chunkFadeMs: 520,
	chunkSizes: [2, 3, 4],
	minOpacity: 0.1,
	baseFill: 0.03,
	baseStroke: 0.05,
	litBaseFill: 0.1,
	litFill: 0.24,
	waveFill: 0.24,
	tokenPattern: /"[^"\n]*"|@?[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*|\d+/g,
} as const;

export const HEXAGON = {
	cornerRadius: 0.09,
} as const;
