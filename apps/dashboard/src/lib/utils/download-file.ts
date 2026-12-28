/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const OBJECT_URL_REVOKE_DELAY_MILLISECONDS = 40_000;
const CONTENT_DISPOSITION_HEADER = 'content-disposition';
const ATTACHMENT_FILENAME = /filename="([^"]+)"/;

export function attachmentFilename(
	response: Response,
	fallback: string
): string {
	return (
		ATTACHMENT_FILENAME.exec(
			response.headers.get(CONTENT_DISPOSITION_HEADER) ?? ''
		)?.[1] ?? fallback
	);
}

export function downloadUrl(url: string, filename?: string): void {
	const anchor = document.createElement('a');
	anchor.href = url;
	if (filename !== undefined) anchor.download = filename;
	anchor.click();
}

export function downloadFile(data: BlobPart, filename: string): void {
	const url = URL.createObjectURL(
		data instanceof Blob ? data : new Blob([data])
	);
	downloadUrl(url, filename);
	window.setTimeout(
		() => URL.revokeObjectURL(url),
		OBJECT_URL_REVOKE_DELAY_MILLISECONDS
	);
}
