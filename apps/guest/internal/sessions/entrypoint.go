// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sessions

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"

	"github.com/snapflowio/guest/internal/shell"
	"github.com/snapflowio/guest/internal/syncmap"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	guestInitLogOrigin = "http://guest-init"
	unixNetwork        = "unix"
)

func entrypointSession() *session {
	commands := syncmap.New[string, *command]()
	commands.SetIfAbsent(EntrypointCommand, &command{id: EntrypointCommand, entrypoint: true})
	return &session{id: EntrypointID, commands: commands}
}

func streamEntrypointLogs(ctx context.Context, follow bool, emit func(guest.LogRecord) error) error {
	query := url.Values{}
	if !follow {
		query.Set(guest.LogsFollowParameter, guest.LogsFollowDisabled)
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, guestInitLogOrigin+guest.ProtocolPath(guest.LogsStreamRoute)+"?"+query.Encode(), nil)
	if err != nil {
		return fmt.Errorf("create entrypoint log request: %w", err)
	}
	client := &http.Client{Transport: &http.Transport{DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, unixNetwork, guest.LogSocketPath)
	}}}
	defer client.CloseIdleConnections()
	response, err := client.Do(request)
	if err != nil {
		return fmt.Errorf("open entrypoint log: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("guest init answered the entrypoint log request with %s", response.Status)
	}
	decoder := json.NewDecoder(response.Body)
	for {
		var record guest.LogRecord
		if err := decoder.Decode(&record); err != nil {
			if errors.Is(err, io.EOF) || ctx.Err() != nil {
				return nil
			}
			return fmt.Errorf("read entrypoint log: %w", err)
		}
		if err := emit(record); err != nil {
			return err
		}
	}
}

func markedRecord(record guest.LogRecord) []byte {
	marker := stdoutMarker
	if record.Stream == guest.OutputStderr {
		marker = stderrMarker
	}
	return append([]byte(marker), record.Data...)
}

func readEntrypointLog(ctx context.Context) ([]byte, bool, error) {
	var output []byte
	if err := streamEntrypointLogs(ctx, false, func(record guest.LogRecord) error {
		output = append(output, markedRecord(record)...)
		return nil
	}); err != nil {
		return nil, false, err
	}
	if len(output) <= shell.MaxCapturedOutputBytes {
		return output, false, nil
	}
	return output[len(output)-shell.MaxCapturedOutputBytes:], true, nil
}

func entrypointLogStream() *LogStream {
	return &LogStream{
		follow: func(ctx context.Context, follow bool, emit func([]byte) error) error {
			return streamEntrypointLogs(ctx, follow, func(record guest.LogRecord) error {
				return emit(markedRecord(record))
			})
		},
		close: func() error { return nil },
	}
}

func PrintEntrypointLogs(ctx context.Context, stdout, stderr io.Writer) error {
	return streamEntrypointLogs(ctx, true, func(record guest.LogRecord) error {
		target := stdout
		if record.Stream == guest.OutputStderr {
			target = stderr
		}
		if _, err := target.Write(record.Data); err != nil {
			return fmt.Errorf("write entrypoint log: %w", err)
		}
		return nil
	})
}
