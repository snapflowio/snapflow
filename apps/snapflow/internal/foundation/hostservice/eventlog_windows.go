// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import (
	"bytes"
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"log/slog"
	"os/exec"
	"strconv"
	"strings"
	"sync"

	"golang.org/x/sys/windows/svc"
	"golang.org/x/sys/windows/svc/eventlog"
)

const (
	eventID           = 1
	maximumEventBytes = 30_000
	eventReader       = "wevtutil.exe"
	errorEventQuery   = "*[System[Provider[@Name='" + ServiceUnit + "'] and (Level=1 or Level=2)]]"
	eventListElement  = "Events"
)

func LogHandler(level slog.Leveler) (slog.Handler, error) {
	managed, err := svc.IsWindowsService()
	if err != nil {
		return nil, fmt.Errorf("detect the Windows service manager: %w", err)
	}
	if !managed {
		return nil, nil
	}
	events, err := eventlog.Open(ServiceUnit)
	if err != nil {
		return nil, fmt.Errorf("open the Snapflow event source: %w", err)
	}
	output := &eventWriter{events: events}
	inner := slog.NewTextHandler(&output.line, &slog.HandlerOptions{Level: level, ReplaceAttr: dropServiceLogFields})
	return &eventHandler{Handler: inner, output: output}, nil
}

type eventHandler struct {
	slog.Handler
	output *eventWriter
}

type eventWriter struct {
	mu     sync.Mutex
	events *eventlog.Log
	line   bytes.Buffer
}

func (handler *eventHandler) Handle(ctx context.Context, record slog.Record) error {
	output := handler.output
	output.mu.Lock()
	defer output.mu.Unlock()
	output.line.Reset()
	if err := handler.Handler.Handle(ctx, record); err != nil {
		return err
	}
	message := string(bytes.ToValidUTF8(output.line.Bytes()[:min(output.line.Len(), maximumEventBytes)], nil))
	switch {
	case record.Level < slog.LevelWarn:
		return output.events.Info(eventID, message)
	case record.Level < slog.LevelError:
		return output.events.Warning(eventID, message)
	default:
		return output.events.Error(eventID, message)
	}
}

func (handler *eventHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return &eventHandler{Handler: handler.Handler.WithAttrs(attrs), output: handler.output}
}

func (handler *eventHandler) WithGroup(name string) slog.Handler {
	return &eventHandler{Handler: handler.Handler.WithGroup(name), output: handler.output}
}

type eventList struct {
	Events []struct {
		Data []string `xml:"EventData>Data"`
	} `xml:"Event"`
}

func RecentErrors(ctx context.Context, limit int) ([]string, error) {
	output, err := exec.CommandContext(ctx, eventReader, "qe", "Application", "/rd:true", "/f:xml",
		"/c:"+strconv.Itoa(limit), "/e:"+eventListElement, "/q:"+errorEventQuery).Output()
	if err != nil {
		if failure, ok := errors.AsType[*exec.ExitError](err); ok {
			return nil, fmt.Errorf("run %s: %s: %w", eventReader, bytes.TrimSpace(failure.Stderr), err)
		}
		return nil, fmt.Errorf("run %s: %w", eventReader, err)
	}
	var list eventList
	if err := xml.Unmarshal(output, &list); err != nil {
		return nil, fmt.Errorf("decode the Snapflow events: %w", err)
	}
	entries := make([]string, 0, len(list.Events))
	for _, event := range list.Events {
		if entry := strings.TrimSpace(strings.Join(event.Data, " ")); entry != "" {
			entries = append(entries, entry)
		}
	}
	return entries, nil
}
