/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { parser as saxParser } from 'sax';

export interface XmlElement {
	readonly name: string;
	readonly parent: string | undefined;
	readonly attributes: Readonly<Record<string, string>>;
	readonly text: string;
}

interface OpenElement {
	readonly name: string;
	readonly attributes: Readonly<Record<string, string>>;
	text: string;
}

const STRICT = true;

export async function walkXmlElements(
	chunks: AsyncIterable<string>,
	onElement: (element: XmlElement) => void
): Promise<void> {
	const parser = saxParser(STRICT, { strictEntities: true });
	const open: OpenElement[] = [];
	const appendText = (text: string): void => {
		const current = open.at(-1);
		if (current) current.text += text;
	};
	parser.onerror = (error) => {
		throw error;
	};
	parser.onopentag = ({ name, attributes }) => {
		open.push({ name, attributes, text: '' });
	};
	parser.ontext = appendText;
	parser.oncdata = appendText;
	parser.onclosetag = () => {
		const element = open.pop();
		if (!element) return;
		onElement({
			name: element.name,
			parent: open.at(-1)?.name,
			attributes: element.attributes,
			text: element.text.trim(),
		});
	};
	for await (const chunk of chunks) parser.write(chunk);
	parser.close();
}
