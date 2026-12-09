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

package vm

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/filecopy"
	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/guestlog"
)

const (
	keptBootFailures        = 32
	diagnosticTailBytes     = 2048
	guestConsoleLinePrefix  = "guest> "
	vmmEventsExcerptHeader  = "\nVMM events (tail):\n"
	guestConsoleExcerptHead = "\nguest console (tail):\n"
)

type guestConsoleError struct {
	cause   error
	excerpt string
}

func (e *guestConsoleError) Error() string {
	return e.cause.Error() + e.excerpt
}

func (e *guestConsoleError) Unwrap() error {
	return e.cause
}

func (v *VM) ExplainExit(ctx context.Context, process cloudhypervisor.Process, cause error) error {
	if cause == nil || !errors.Is(cause, cloudhypervisor.ErrProcessExited) {
		return cause
	}
	instanceID := v.spec.ID
	exit := process.ExitDescription()
	explained := cloudhypervisor.WithLogTail(fmt.Errorf("%w (%s)", cause, exit), v.launcher.paths.InstanceVMMLog(instanceID))
	explained = fmt.Errorf("%w%s", explained, v.launcher.vmmEventsExcerpt(ctx, instanceID))
	var withConsole *guestConsoleError
	if !errors.As(cause, &withConsole) {
		explained = v.WithGuestConsole(ctx, explained)
	}
	v.launcher.logger.WarnContext(ctx, "microVM process exited before the guest was ready",
		"instance_id", instanceID,
		"exit", exit,
		"error", explained,
		"kept_logs", v.launcher.keepBootFailureLogs(ctx, instanceID),
	)
	return explained
}

func (l *Launcher) keepBootFailureLogs(ctx context.Context, instanceID string) string {
	kept := l.paths.SystemBootFailure(instanceID)
	if err := l.copyBootFailureLogs(context.WithoutCancel(ctx), instanceID, kept); err != nil {
		l.logger.WarnContext(ctx, "could not keep the logs of a failed boot", "instance_id", instanceID, "error", err)
		return ""
	}
	if err := l.pruneBootFailureLogs(); err != nil {
		l.logger.WarnContext(ctx, "could not prune the logs of earlier failed boots", "error", err)
	}
	return kept
}

func (l *Launcher) copyBootFailureLogs(ctx context.Context, instanceID, kept string) error {
	if err := os.RemoveAll(kept); err != nil {
		return fmt.Errorf("replace kept boot logs: %w", err)
	}
	if err := os.MkdirAll(kept, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create kept boot log directory: %w", err)
	}
	var failures []error
	for _, source := range []string{
		l.paths.InstanceAppLog(instanceID),
		l.paths.InstanceVMMLog(instanceID),
		l.paths.InstanceVMMEvents(instanceID),
	} {
		if err := filecopy.File(ctx, source, filepath.Join(kept, filepath.Base(source))); err != nil && !errors.Is(err, os.ErrNotExist) {
			failures = append(failures, fmt.Errorf("keep %s: %w", source, err))
		}
	}
	return errors.Join(failures...)
}

func (l *Launcher) pruneBootFailureLogs() error {
	entries, err := os.ReadDir(l.paths.SystemBootFailuresDir())
	if err != nil {
		return fmt.Errorf("list kept boot logs: %w", err)
	}
	if len(entries) <= keptBootFailures {
		return nil
	}
	modified := make(map[string]time.Time, len(entries))
	for _, entry := range entries {
		info, err := entry.Info()
		if err != nil {
			return fmt.Errorf("inspect kept boot logs %s: %w", entry.Name(), err)
		}
		modified[entry.Name()] = info.ModTime()
	}
	slices.SortFunc(entries, func(left, right os.DirEntry) int {
		return modified[right.Name()].Compare(modified[left.Name()])
	})
	var failures []error
	for _, entry := range entries[keptBootFailures:] {
		if err := os.RemoveAll(l.paths.SystemBootFailure(entry.Name())); err != nil {
			failures = append(failures, fmt.Errorf("remove kept boot logs %s: %w", entry.Name(), err))
		}
	}
	return errors.Join(failures...)
}

func (v *VM) WithGuestConsole(ctx context.Context, cause error) error {
	instanceID := v.spec.ID
	tail, err := guestlog.ReadTail(v.launcher.paths.InstanceAppLog(instanceID), diagnosticTailBytes)
	if err != nil {
		v.launcher.logger.DebugContext(ctx, "guest console tail unavailable", "instance_id", instanceID, "error", err)
		return cause
	}
	if len(tail) == 0 {
		return cause
	}
	return &guestConsoleError{
		cause:   cause,
		excerpt: guestConsoleExcerptHead + guestlog.Quoted(string(tail), diagnosticTailBytes, guestConsoleLinePrefix),
	}
}

func (l *Launcher) vmmEventsExcerpt(ctx context.Context, instanceID string) string {
	tail, err := guestlog.ReadTail(l.paths.InstanceVMMEvents(instanceID), diagnosticTailBytes)
	if err != nil {
		l.logger.DebugContext(ctx, "VMM event log tail unavailable", "instance_id", instanceID, "error", err)
		return ""
	}
	if len(tail) == 0 {
		return ""
	}
	return vmmEventsExcerptHeader + strings.Join(strings.Fields(string(tail)), " ")
}
