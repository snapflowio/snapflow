// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package guestoutput

import (
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	escape            = 0x1b
	bell              = 0x07
	csiIntroducer     = '['
	oscIntroducer     = ']'
	dcsIntroducer     = 'P'
	apcIntroducer     = '_'
	pmIntroducer      = '^'
	sosIntroducer     = 'X'
	stringTerminator  = '\\'
	csiFinalFirst     = 0x40
	csiFinalLast      = 0x7e
	lineSeparator     = '\n'
	tabulation        = '\t'
	singleLineSpacing = ' '
)

func Text(value string, maximumBytes int) string {
	return sanitize(value, maximumBytes, true)
}

func Line(value string, maximumBytes int) string {
	return sanitize(value, maximumBytes, false)
}

func Quoted(value string, maximumBytes int, prefix string) string {
	lines := strings.Split(strings.TrimRight(Text(value, maximumBytes), string(lineSeparator)), string(lineSeparator))
	for index, line := range lines {
		lines[index] = prefix + line
	}
	return strings.Join(lines, string(lineSeparator))
}

func sanitize(value string, maximumBytes int, keepLines bool) string {
	var result strings.Builder
	result.Grow(min(len(value), maximumBytes))
	for index := 0; index < len(value); {
		if value[index] == escape {
			index = skipEscape(value, index)
			continue
		}
		character, width := utf8.DecodeRuneInString(value[index:])
		index += width
		character, keep := printable(character, keepLines)
		if !keep {
			continue
		}
		if result.Len()+utf8.RuneLen(character) > maximumBytes {
			break
		}
		result.WriteRune(character)
	}
	return result.String()
}

func printable(character rune, keepLines bool) (rune, bool) {
	switch {
	case character == lineSeparator || character == tabulation:
		if keepLines {
			return character, true
		}
		return singleLineSpacing, true
	case unicode.IsControl(character), unicode.Is(unicode.Bidi_Control, character), unicode.Is(unicode.Cf, character):
		return 0, false
	default:
		return character, true
	}
}

func skipEscape(value string, index int) int {
	index++
	if index >= len(value) {
		return index
	}
	introducer := value[index]
	index++
	switch introducer {
	case csiIntroducer:
		return skipControlSequence(value, index)
	case oscIntroducer, dcsIntroducer, apcIntroducer, pmIntroducer, sosIntroducer:
		return skipControlString(value, index)
	default:
		return index
	}
}

func skipControlSequence(value string, index int) int {
	for index < len(value) {
		final := value[index]
		index++
		if final >= csiFinalFirst && final <= csiFinalLast {
			return index
		}
	}
	return index
}

func skipControlString(value string, index int) int {
	terminator := string([]byte{escape, stringTerminator})
	for index < len(value) {
		if value[index] == bell {
			return index + 1
		}
		if strings.HasPrefix(value[index:], terminator) {
			return index + len(terminator)
		}
		index++
	}
	return index
}
