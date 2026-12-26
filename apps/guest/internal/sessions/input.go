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
	"os"
	"strings"
	"syscall"
	"time"

	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/guestenv"
)

const (
	inputPipeMode           = 0o600
	lineEnding              = "\n"
	inputReaderWaitTimeout  = 2 * time.Second
	inputReaderPollInterval = 10 * time.Millisecond
)

func (s *Service) SendInput(ctx context.Context, sessionID, commandID, data string) error {
	_, target, err := s.lookupCommand(sessionID, commandID)
	if err != nil {
		return err
	}
	if exitCode := target.recordedExitCode(); exitCode != nil {
		return httperror.NewGone(fmt.Errorf("command has already completed with exit code %d", *exitCode))
	}
	if !strings.HasSuffix(data, lineEnding) {
		data += lineEnding
	}
	input, err := openInput(ctx, target)
	if err != nil {
		return inputError(err)
	}
	if !target.suppressInputEcho {
		if err := target.echo(data); err != nil {
			s.logger.Debug("Failed to echo input to the command log", "error", err)
		}
	}
	stop := context.AfterFunc(ctx, func() {
		if err := input.SetWriteDeadline(time.Now()); err != nil {
			s.logger.Debug("Failed to stop writing command input", "error", err)
		}
	})
	defer stop()
	_, writeErr := input.WriteString(data)
	if err := errors.Join(writeErr, input.Close()); err != nil {
		return inputError(err)
	}
	return nil
}

func inputError(err error) error {
	if errors.Is(err, syscall.ENXIO) || errors.Is(err, syscall.EPIPE) || errors.Is(err, os.ErrNotExist) {
		return httperror.NewGone(errors.New("command is no longer reading input"))
	}
	if errors.Is(err, os.ErrDeadlineExceeded) || errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return httperror.NewRequestTimeout(errors.New("the request ended before the command read all of its input"))
	}
	return httperror.NewInternal(fmt.Errorf("write to input pipe: %w", err))
}

func openInput(ctx context.Context, target *command) (*os.File, error) {
	deadline := time.Now().Add(inputReaderWaitTimeout)
	for {
		input, err := openInputPipe(target.inputPath())
		if !errors.Is(err, syscall.ENXIO) || !time.Now().Before(deadline) {
			return input, err
		}
		select {
		case <-target.finished:
			return nil, err
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(inputReaderPollInterval):
		}
	}
}

func openInputPipe(path string) (*os.File, error) {
	var input *os.File
	err := guestenv.Enter(func() error {
		opened, err := os.OpenFile(path, os.O_WRONLY|syscall.O_NONBLOCK, inputPipeMode)
		input = opened
		return err
	})
	return input, err
}
