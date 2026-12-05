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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/internal/exitinfo"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/internal/guestoutput"
	"github.com/snapflowio/microvm-go/internal/state"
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

func (b *Backend) explainVMMExit(ctx context.Context, metadata state.InstanceMetadata, process hypervisor.Process, cause error) error {
	if cause == nil || !errors.Is(cause, errVMMExited) {
		return cause
	}
	exit := process.ExitDescription()
	explained := hypervisor.WithLogTail(fmt.Errorf("%w (%s)", cause, exit), b.paths.InstanceVMMLog(metadata.ID))
	explained = fmt.Errorf("%w%s", explained, b.vmmEventsExcerpt(ctx, metadata.ID))
	var withConsole *guestConsoleError
	if !errors.As(cause, &withConsole) {
		explained = b.withGuestConsole(ctx, explained, metadata.ID)
	}
	slog.WarnContext(ctx, "microVM process exited before the guest was ready",
		"instance_id", metadata.ID,
		"exit", exit,
		"error", explained,
		"kept_logs", b.keepBootFailureLogs(ctx, metadata.ID),
	)
	return explained
}

func (b *Backend) keepBootFailureLogs(ctx context.Context, instanceID string) string {
	kept := b.paths.SystemBootFailure(instanceID)
	if err := b.linkBootFailureLogs(instanceID, kept); err != nil {
		slog.WarnContext(ctx, "could not keep the logs of a failed boot", "instance_id", instanceID, "error", err)
		return ""
	}
	if err := b.pruneBootFailureLogs(); err != nil {
		slog.WarnContext(ctx, "could not prune the logs of earlier failed boots", "error", err)
	}
	return kept
}

func (b *Backend) linkBootFailureLogs(instanceID, kept string) error {
	if err := os.RemoveAll(kept); err != nil {
		return fmt.Errorf("replace kept boot logs: %w", err)
	}
	if err := os.MkdirAll(kept, filemode.PrivateDirectory); err != nil {
		return fmt.Errorf("create kept boot log directory: %w", err)
	}
	var failures []error
	for _, source := range []string{
		b.paths.InstanceAppLog(instanceID),
		b.paths.InstanceVMMLog(instanceID),
		b.paths.InstanceVMMEvents(instanceID),
	} {
		if err := os.Link(source, filepath.Join(kept, filepath.Base(source))); err != nil && !errors.Is(err, os.ErrNotExist) {
			failures = append(failures, fmt.Errorf("keep %s: %w", source, err))
		}
	}
	return errors.Join(failures...)
}

func (b *Backend) pruneBootFailureLogs() error {
	entries, err := os.ReadDir(b.paths.SystemBootFailuresDir())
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
		if err := os.RemoveAll(b.paths.SystemBootFailure(entry.Name())); err != nil {
			failures = append(failures, fmt.Errorf("remove kept boot logs %s: %w", entry.Name(), err))
		}
	}
	return errors.Join(failures...)
}

func (b *Backend) withGuestConsole(ctx context.Context, cause error, instanceID string) error {
	tail, err := exitinfo.ReadTail(b.paths.InstanceAppLog(instanceID), diagnosticTailBytes)
	if err != nil {
		slog.DebugContext(ctx, "guest console tail unavailable", "instance_id", instanceID, "error", err)
		return cause
	}
	if len(tail) == 0 {
		return cause
	}
	return &guestConsoleError{
		cause:   cause,
		excerpt: guestConsoleExcerptHead + guestoutput.Quoted(string(tail), diagnosticTailBytes, guestConsoleLinePrefix),
	}
}

func (b *Backend) vmmEventsExcerpt(ctx context.Context, instanceID string) string {
	tail, err := exitinfo.ReadTail(b.paths.InstanceVMMEvents(instanceID), diagnosticTailBytes)
	if err != nil {
		slog.DebugContext(ctx, "VMM event log tail unavailable", "instance_id", instanceID, "error", err)
		return ""
	}
	if len(tail) == 0 {
		return ""
	}
	return vmmEventsExcerptHeader + strings.Join(strings.Fields(string(tail)), " ")
}
