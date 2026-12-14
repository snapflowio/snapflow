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

package guestinit

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"regexp"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
)

const (
	logPatternLineLimit = 64 << 10
	logLineSeparator    = '\n'
)

func workloadReadiness(spec *guest.WorkloadSpec) *guest.WorkloadReadiness {
	if spec == nil {
		return nil
	}
	return spec.Readiness
}

func workloadAwaitingReadiness(spec *guest.WorkloadSpec) (bool, error) {
	if workloadReadiness(spec) == nil {
		return false, nil
	}
	_, err := os.Stat(guest.WorkloadReadyReceiptPath)
	switch {
	case err == nil:
		return false, nil
	case errors.Is(err, os.ErrNotExist):
		return true, nil
	default:
		return false, fmt.Errorf("check workload readiness receipt: %w", err)
	}
}

func clearWorkloadReadiness() {
	if err := fileio.Remove(guest.WorkloadReadyReceiptPath, "workload readiness receipt"); err != nil {
		Log("%v", err)
	}
}

func (s *workloadSupervisor) watchReadiness(ctx context.Context, config workloadConfig, readiness guest.WorkloadReadiness, matcher *logPatternMatcher, output *workloadLog) {
	started := time.Now()
	interval := time.Duration(readiness.IntervalSeconds) * time.Second
	var ticks <-chan time.Time
	if matcher == nil {
		if s.probe(ctx, config, readiness.Probe, interval) {
			markWorkloadReady(ctx, started, output)
			return
		}
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		ticks = ticker.C
	}
	startGrace := time.NewTimer(time.Duration(readiness.StartGraceSeconds) * time.Second)
	defer startGrace.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-matcher.matched():
			markWorkloadReady(ctx, started, output)
			return
		case <-ticks:
			if s.probe(ctx, config, readiness.Probe, interval) {
				markWorkloadReady(ctx, started, output)
				return
			}
		case <-startGrace.C:
			output.annotate("readiness probe has not passed within the %ds start grace; still probing", readiness.StartGraceSeconds)
		}
	}
}

func (s *workloadSupervisor) probe(ctx context.Context, config workloadConfig, action guest.WorkloadAction, timeout time.Duration) bool {
	probeContext, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	return s.performAction(probeContext, config, action, io.Discard, io.Discard) == nil
}

func markWorkloadReady(ctx context.Context, started time.Time, output *workloadLog) {
	if ctx.Err() != nil {
		return
	}
	readyAt := time.Now()
	if err := fileio.WriteAtomic(guest.WorkloadReadyReceiptPath, guestcontrol.FormatWorkloadReadyTime(readyAt), fileio.PrivateFile); err != nil {
		Log("record workload readiness: %v", err)
		return
	}
	output.annotate("workload became ready after %s", readyAt.Sub(started).Round(hookDurationPrecision))
}

type logPatternMatcher struct {
	pattern *regexp.Regexp
	found   chan struct{}
	once    sync.Once
}

func newLogPatternMatcher(readiness *guest.WorkloadReadiness) (*logPatternMatcher, error) {
	if readiness == nil || readiness.Probe.Kind != guest.WorkloadActionLog {
		return nil, nil
	}
	pattern, err := regexp.Compile(readiness.Probe.Pattern)
	if err != nil {
		return nil, fmt.Errorf("compile workload readiness log pattern: %w", err)
	}
	return &logPatternMatcher{pattern: pattern, found: make(chan struct{})}, nil
}

func (matcher *logPatternMatcher) matched() <-chan struct{} {
	if matcher == nil {
		return nil
	}
	return matcher.found
}

func (matcher *logPatternMatcher) writers() []io.Writer {
	if matcher == nil {
		return nil
	}
	return []io.Writer{&logPatternWriter{matcher: matcher}}
}

func (matcher *logPatternMatcher) match(line []byte) bool {
	if !matcher.pattern.Match(line) {
		return false
	}
	matcher.once.Do(func() { close(matcher.found) })
	return true
}

type logPatternWriter struct {
	matcher *logPatternMatcher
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
