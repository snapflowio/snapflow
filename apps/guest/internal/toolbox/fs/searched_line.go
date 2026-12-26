// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"bufio"
	"bytes"
	"errors"
)

const lineEnding = '\n'

type searchedLine struct {
	pattern []byte
	content []byte
	overlap []byte
	matched bool
	cut     bool
}

func (l *searchedLine) read(reader *bufio.Reader) bool {
	l.content, l.overlap, l.matched, l.cut = l.content[:0], l.overlap[:0], false, false
	for {
		fragment, err := reader.ReadSlice(lineEnding)
		ended := err == nil
		l.search(bytes.TrimSuffix(fragment, []byte{lineEnding}))
		if ended {
			l.content = bytes.TrimSuffix(l.content, []byte{'\r'})
			return true
		}
		if !errors.Is(err, bufio.ErrBufferFull) {
			return len(l.content) > 0
		}
	}
}

func (l *searchedLine) search(fragment []byte) {
	kept := fragment[:min(len(fragment), maxSearchLineBytes-len(l.content))]
	l.content = append(l.content, kept...)
	l.cut = l.cut || len(kept) < len(fragment)
	if l.matched {
		return
	}
	l.overlap = append(l.overlap, fragment...)
	l.matched = bytes.Contains(l.overlap, l.pattern)
	remaining := max(len(l.overlap)-len(l.pattern)+1, 0)
	l.overlap = append(l.overlap[:0], l.overlap[remaining:]...)
}
