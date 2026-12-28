/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { constants, createGzip } from 'node:zlib';
import {
	GIT_PROCESS,
	GIT_WORKSPACE,
	SOURCE_ARCHIVE,
} from '../constants/git-fetch.constants';
import { GIT_SOURCE_ERRORS } from '../exceptions/git-source.exception';
import type { GitWorkspace } from '../types/git-fetch.types';
import { runProcess } from './process.util';

interface SourceArchive {
	path: string;
	hash: string;
	sizeBytes: number;
}

const ARCHIVE_ARGUMENTS = [
	'--create',
	'--format=gnu',
	'--sort=name',
	'--mtime=@0',
	'--owner=0',
	'--group=0',
	'--numeric-owner',
	'--mode=u+rwX,go+rX,go-w',
	'--hard-dereference',
	'--exclude=.git',
	'.',
] as const;

export async function createSourceArchive({
	directory,
	tree,
	signal,
}: GitWorkspace): Promise<SourceArchive> {
	const path = join(directory, GIT_WORKSPACE.ARCHIVE);
	const digest = createHash(SOURCE_ARCHIVE.DIGEST_ALGORITHM);
	let sizeBytes = 0;
	const measured = new Transform({
		transform(chunk: Buffer, _, done) {
			sizeBytes += chunk.byteLength;
			digest.update(chunk);
			if (sizeBytes > SOURCE_ARCHIVE.MAXIMUM_BYTES) {
				done(GIT_SOURCE_ERRORS.tooLarge(SOURCE_ARCHIVE.MAXIMUM_BYTES));
			} else {
				done(null, chunk);
			}
		},
	});
	await runProcess(
		GIT_PROCESS.TAR,
		ARCHIVE_ARGUMENTS,
		{
			cwd: tree,
			env: { PATH: GIT_PROCESS.PATH, LANG: GIT_PROCESS.LOCALE },
			signal,
		},
		(entries) =>
			pipeline(
				entries,
				createGzip({ level: constants.Z_BEST_SPEED }),
				measured,
				createWriteStream(path),
				{ signal }
			)
	);
	return { path, hash: digest.digest('hex'), sizeBytes };
}
