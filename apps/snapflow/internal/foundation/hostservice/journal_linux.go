// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"sync"

	"github.com/coreos/go-systemd/v22/journal"
)

const (
	priorityPrefix       = "<%d>"
	journalErrorPriority = "err"
	journalNoEntries     = "-- No entries --"
)

func LogHandler(level slog.Leveler) (slog.Handler, error) {
	connected, err := journal.StdoutIsJournalStream()
	if err != nil {
		return nil, fmt.Errorf("detect the journal stream: %w", err)
	}
	if !connected {
		return nil, nil
	}
	return newJournalHandler(os.Stdout, level), nil
}

type journalHandler struct {
	inner  slog.Handler
	output *priorityWriter
}

var _ slog.Handler = (*journalHandler)(nil)

func newJournalHandler(writer io.Writer, level slog.Leveler) *journalHandler {
	output := &priorityWriter{writer: writer}
	inner := slog.NewTextHandler(output, &slog.HandlerOptions{Level: level, ReplaceAttr: dropServiceLogFields})
	return &journalHandler{inner: inner, output: output}
}

func (handler *journalHandler) Enabled(ctx context.Context, level slog.Level) bool {
	return handler.inner.Enabled(ctx, level)
}

func (handler *journalHandler) Handle(ctx context.Context, record slog.Record) error {
	handler.output.mu.Lock()
	defer handler.output.mu.Unlock()
	handler.output.priority = journalPriority(record.Level)
	return handler.inner.Handle(ctx, record)
}

func (handler *journalHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return &journalHandler{inner: handler.inner.WithAttrs(attrs), output: handler.output}
}

func (handler *journalHandler) WithGroup(name string) slog.Handler {
	return &journalHandler{inner: handler.inner.WithGroup(name), output: handler.output}
}

type priorityWriter struct {
	mu       sync.Mutex
	writer   io.Writer
	priority journal.Priority
}

func (output *priorityWriter) Write(record []byte) (int, error) {
	line := append(fmt.Appendf(nil, priorityPrefix, output.priority), record...)
	if _, err := output.writer.Write(line); err != nil {
		return 0, err
	}
	return len(record), nil
}

func journalPriority(level slog.Level) journal.Priority {
	switch {
	case level < slog.LevelInfo:
		return journal.PriDebug
	case level < slog.LevelWarn:
		return journal.PriInfo
	case level < slog.LevelError:
		return journal.PriWarning
	default:
		return journal.PriErr
	}
}

func RecentErrors(ctx context.Context, limit int) ([]string, error) {
	output, err := exec.CommandContext(ctx, "journalctl", "--unit", ServiceUnit, "--no-pager",
		"--priority", journalErrorPriority, "--lines", strconv.Itoa(limit), "--output", "cat").CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("run journalctl: %s: %w", strings.TrimSpace(string(output)), err)
	}
	entries := []string{}
	for line := range strings.Lines(string(output)) {
		if trimmed := strings.TrimSpace(line); trimmed != "" && trimmed != journalNoEntries {
			entries = append(entries, trimmed)
		}
	}
	return entries, nil
}
