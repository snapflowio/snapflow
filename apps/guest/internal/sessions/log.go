// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sessions

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/shell"
)

const tailChunkSize = 32 << 10

func (s *Service) CommandLog(ctx context.Context, sessionID, commandID string) ([]byte, bool, error) {
	_, target, err := s.lookupCommand(sessionID, commandID)
	if err != nil {
		return nil, false, err
	}
	if target.entrypoint {
		output, truncated, err := readEntrypointLog(ctx)
		if err != nil {
			return nil, false, httperror.NewInternal(err)
		}
		return output, truncated, nil
	}
	output, truncated, err := shell.ReadTail(target.outputPath(), shell.MaxCapturedOutputBytes)
	if err != nil {
		return nil, false, logFileError(err)
	}
	return output, truncated || target.log.isTruncated(), nil
}

type LogStream struct {
	follow func(ctx context.Context, follow bool, emit func([]byte) error) error
	close  func() error
}

func (s *Service) OpenCommandLog(sessionID, commandID string) (*LogStream, error) {
	_, target, err := s.lookupCommand(sessionID, commandID)
	if err != nil {
		return nil, err
	}
	if target.entrypoint {
		return entrypointLogStream(), nil
	}
	logFile, err := os.Open(target.outputPath())
	if err != nil {
		return nil, logFileError(err)
	}
	return commandLogStream(logFile, target), nil
}

func commandLogStream(file *os.File, target *command) *LogStream {
	return &LogStream{
		follow: func(ctx context.Context, follow bool, emit func([]byte) error) error {
			return tail(ctx, file, target, follow, emit)
		},
		close: file.Close,
	}
}

func (l *LogStream) Follow(ctx context.Context, follow bool, emit func([]byte) error) error {
	return errors.Join(l.follow(ctx, follow, emit), l.Close())
}

func (l *LogStream) Close() error {
	return l.close()
}

func tail(ctx context.Context, reader io.Reader, target *command, follow bool, emit func([]byte) error) error {
	buffer := make([]byte, tailChunkSize)
	for {
		finished := target.hasFinished()
		appended := target.log.appended()
		if err := drain(reader, buffer, emit); err != nil || !follow || finished {
			return err
		}
		select {
		case <-ctx.Done():
			return nil
		case <-target.finished:
		case <-appended:
		}
	}
}

func drain(reader io.Reader, buffer []byte, emit func([]byte) error) error {
	for {
		read, err := reader.Read(buffer)
		if read > 0 {
			if emitErr := emit(buffer[:read]); emitErr != nil {
				return emitErr
			}
		}
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read command log: %w", err)
		}
	}
}

func logFileError(err error) error {
	switch {
	case errors.Is(err, os.ErrNotExist):
		return httperror.NewNotFound(err)
	case errors.Is(err, os.ErrPermission):
		return httperror.NewForbidden(err)
	default:
		return httperror.NewInternal(err)
	}
}
