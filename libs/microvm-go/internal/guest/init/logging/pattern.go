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

//go:build linux

package logging

import (
	"bytes"
	"fmt"
	"io"
	"regexp"
	"sync"

	"github.com/snapflowio/microvm-go/guest"
)

const (
	logPatternLineLimit = 64 << 10
	logLineSeparator    = '\n'
)

type PatternMatcher struct {
	pattern *regexp.Regexp
	found   chan struct{}
	once    sync.Once
}

func NewPatternMatcher(readiness *guest.WorkloadReadiness) (*PatternMatcher, error) {
	if readiness == nil || readiness.Probe.Kind != guest.WorkloadActionLog {
		return nil, nil
	}
	pattern, err := regexp.Compile(readiness.Probe.Pattern)
	if err != nil {
		return nil, fmt.Errorf("compile workload readiness log pattern: %w", err)
	}
	return &PatternMatcher{pattern: pattern, found: make(chan struct{})}, nil
}

func (matcher *PatternMatcher) Matched() <-chan struct{} {
	if matcher == nil {
		return nil
	}
	return matcher.found
}

func (matcher *PatternMatcher) Writers() []io.Writer {
	if matcher == nil {
		return nil
	}
	return []io.Writer{&logPatternWriter{matcher: matcher}}
}

func (matcher *PatternMatcher) match(line []byte) bool {
	if !matcher.pattern.Match(line) {
		return false
	}
	matcher.once.Do(func() { close(matcher.found) })
	return true
}

type logPatternWriter struct {
	matcher *PatternMatcher
	pending []byte
	done    bool
}

func (writer *logPatternWriter) Write(data []byte) (int, error) {
	if writer.done {
		return len(data), nil
	}
	writer.pending = append(writer.pending, data...)
	for {
		index := bytes.IndexByte(writer.pending, logLineSeparator)
		if index < 0 {
			break
		}
		if writer.matcher.match(writer.pending[:index]) {
			writer.done = true
			writer.pending = nil
			return len(data), nil
		}
		writer.pending = writer.pending[index+1:]
	}
	if len(writer.pending) > logPatternLineLimit {
		writer.done = writer.matcher.match(writer.pending)
		writer.pending = nil
	}
	return len(data), nil
}
