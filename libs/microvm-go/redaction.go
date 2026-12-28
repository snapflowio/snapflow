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

package microvm

import (
	"bytes"
	"io"
	"maps"
	"slices"
	"strconv"
	"unicode"
	"unicode/utf8"
)

const (
	minimumRedactedBytes = 4
	minimumEmbeddedBytes = 8
	portNumberBits       = 16
	redactedValue        = "[redacted]"
)

type Redactor struct {
	sink     io.Writer
	secrets  [][]byte
	held     []byte
	previous []byte
}

func NewRedactor(sink io.Writer, environment map[string]string) *Redactor {
	redactor := &Redactor{sink: sink}
	for value := range maps.Values(environment) {
		if len(value) >= minimumRedactedBytes && !isPlainSetting(value) {
			redactor.secrets = append(redactor.secrets, []byte(value))
		}
	}
	slices.SortFunc(redactor.secrets, func(left, right []byte) int { return len(right) - len(left) })
	return redactor
}

func isPlainSetting(value string) bool {
	if _, err := strconv.ParseBool(value); err == nil {
		return true
	}
	_, err := strconv.ParseUint(value, 10, portNumberBits)
	return err == nil
}

func (r *Redactor) Write(content []byte) (int, error) {
	safe := r.redact(slices.Concat(r.held, content), r.mayBecomeSecret)
	if _, err := r.sink.Write(safe); err != nil {
		return 0, err
	}
	return len(content), nil
}

func (r *Redactor) Flush() error {
	remaining := r.redact(r.held, func([]byte) bool { return false })
	if len(remaining) == 0 {
		return nil
	}
	_, err := r.sink.Write(remaining)
	return err
}

func (r *Redactor) redact(pending []byte, undecided func([]byte) bool) []byte {
	safe := make([]byte, 0, len(pending))
	for len(pending) > 0 && !undecided(pending) {
		length := r.secretLength(pending)
		if length > 0 {
			safe = append(safe, redactedValue...)
		} else {
			length = 1
			safe = append(safe, pending[0])
		}
		r.remember(pending[:length])
		pending = pending[length:]
	}
	r.held = pending
	return safe
}

func (r *Redactor) remember(content []byte) {
	r.previous = append(r.previous, content...)
	r.previous = r.previous[max(0, len(r.previous)-utf8.UTFMax):]
}

func (r *Redactor) secretLength(content []byte) int {
	for _, secret := range r.secrets {
		if bytes.HasPrefix(content, secret) && (len(secret) >= minimumEmbeddedBytes || r.standsAlone(content[len(secret):])) {
			return len(secret)
		}
	}
	return 0
}

func (r *Redactor) standsAlone(following []byte) bool {
	before, _ := utf8.DecodeLastRune(r.previous)
	after, _ := utf8.DecodeRune(following)
	return !isWordRune(before) && !isWordRune(after)
}

func isWordRune(character rune) bool {
	return character == '_' || unicode.IsLetter(character) || unicode.IsDigit(character)
}

func (r *Redactor) mayBecomeSecret(content []byte) bool {
	return slices.ContainsFunc(r.secrets, func(secret []byte) bool {
		if len(content) < len(secret) {
			return bytes.HasPrefix(secret, content)
		}
		return len(secret) < minimumEmbeddedBytes && bytes.HasPrefix(content, secret) && !utf8.FullRune(content[len(secret):])
	})
}
