// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package session

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"

	common_errors "github.com/snapflowio/common-go/pkg/errors"
	"github.com/snapflowio/guest/internal/syncmap"
	"github.com/snapflowio/microvm-go/guest"
)

func newEntrypointCommand() *command {
	return &command{id: EntrypointCommand, dir: guest.WorkloadLogDirectory}
}

func entrypointSession() (*session, error) {
	entrypointCommand := newEntrypointCommand()
	if _, err := os.Stat(entrypointCommand.outputPath()); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, common_errors.NewNotFoundError(errors.New("session not found"))
		}
		return nil, common_errors.NewInternalServerError(fmt.Errorf("inspect the entrypoint log: %w", err))
	}
	commands := syncmap.New[string, *command]()
	commands.SetIfAbsent(EntrypointCommand, entrypointCommand)
	return &session{id: EntrypointID, dir: guest.WorkloadLogDirectory, commands: commands}, nil
}

func PrintEntrypointLogs(ctx context.Context, stdout, stderr io.Writer) error {
	entrypointCommand := newEntrypointCommand()
	logFile, err := os.Open(entrypointCommand.outputPath())
	if err != nil {
		return fmt.Errorf("open entrypoint log: %w", err)
	}
	defer logFile.Close()
	var demux demuxer
	write := func(chunks []logChunk) error {
		for _, chunk := range chunks {
			target := stdout
			if chunk.stream == streamStderr {
				target = stderr
			}
			if _, err := target.Write(chunk.data); err != nil {
				return fmt.Errorf("write entrypoint log: %w", err)
			}
		}
		return nil
	}
	if err := tail(ctx, logFile, true, entrypointCommand.exitCodePath(), func(data []byte) error {
		return write(demux.feed(data))
	}); err != nil {
		return err
	}
	return write(demux.flush())
}
