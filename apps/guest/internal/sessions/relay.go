// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sessions

import (
	"bufio"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"sync"
	"syscall"

	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/shell"
)

const (
	pipeMode     = 0o600
	statusEnding = '\n'
)

type relayStream struct {
	*shell.PipeStream

	holder *os.File
}

type relay struct {
	command      *command
	logger       *slog.Logger
	streams      []relayStream
	status       *os.File
	statusHolder *os.File
	inputHolder  *os.File
	copied       sync.WaitGroup
}

func startRelay(created *command, user guestenv.User, async bool, logger *slog.Logger) (*relay, error) {
	logFile, err := createCommandLog(created)
	if err != nil {
		return nil, err
	}
	created.log.attach(logFile)
	output := &relay{command: created, logger: logger}
	if err := guestenv.Enter(func() error {
		if err := prepareCommandFiles(created, user); err != nil {
			return err
		}
		return output.openPipes(async)
	}); err != nil {
		return nil, errors.Join(err, output.release())
	}
	for _, stream := range output.streams {
		output.copied.Go(func() {
			if err := stream.Pump(); err != nil {
				logger.Debug("Failed to relay command output", "commandId", created.id, "error", err)
			}
		})
	}
	return output, nil
}

func (r *relay) openPipes(async bool) error {
	streams := []struct {
		path   string
		marker string
	}{
		{path: r.command.stdoutPath(), marker: stdoutMarker},
		{path: r.command.stderrPath(), marker: stderrMarker},
	}
	for _, stream := range streams {
		reader, holder, err := openPipe(stream.path)
		if err != nil {
			return err
		}
		opened, err := shell.NewPipeStream(reader, r.command.log.stream(stream.marker))
		if err != nil {
			return errors.Join(err, reader.Close(), holder.Close())
		}
		r.streams = append(r.streams, relayStream{PipeStream: opened, holder: holder})
	}
	status, statusHolder, err := openPipe(r.command.statusPath())
	if err != nil {
		return err
	}
	r.status, r.statusHolder = status, statusHolder
	if !async {
		return nil
	}
	inputHolder, err := os.OpenFile(r.command.inputPath(), os.O_RDWR, 0)
	if err != nil {
		return fmt.Errorf("hold %s open: %w", r.command.inputPath(), err)
	}
	r.inputHolder = inputHolder
	return nil
}

func openPipe(path string) (*os.File, *os.File, error) {
	reader, err := os.OpenFile(path, os.O_RDONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		return nil, nil, fmt.Errorf("open %s for reading: %w", path, err)
	}
	holder, err := os.OpenFile(path, os.O_WRONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		return nil, nil, errors.Join(fmt.Errorf("hold %s open: %w", path, err), reader.Close())
	}
	return reader, holder, nil
}

func (r *relay) awaitExit(ended <-chan struct{}) (int, error) {
	received := make(chan struct{})
	defer close(received)
	go func() {
		select {
		case <-ended:
			r.abandonStatus()
		case <-received:
		}
	}()
	return r.readStatus()
}

func (r *relay) drain() error {
	var err error
	for _, stream := range r.streams {
		err = errors.Join(err, stream.Drain())
	}
	return err
}

func (r *relay) readStatus() (int, error) {
	line, err := bufio.NewReader(r.status).ReadString(statusEnding)
	if err != nil {
		return 0, fmt.Errorf("read command exit status: %w", err)
	}
	exitCode, err := strconv.Atoi(strings.TrimSpace(line))
	if err != nil {
		return 0, fmt.Errorf("parse command exit status %q: %w", line, err)
	}
	return exitCode, nil
}

func (r *relay) abandonStatus() {
	if err := closeHolder(r.statusHolder); err != nil {
		r.logger.Debug("Failed to stop waiting for the command exit status", "commandId", r.command.id, "error", err)
	}
}

func (r *relay) release() error {
	err := errors.Join(closeHolder(r.statusHolder), closeHolder(r.inputHolder))
	for _, stream := range r.streams {
		err = errors.Join(err, closeHolder(stream.holder))
	}
	r.copied.Wait()
	for _, stream := range r.streams {
		err = errors.Join(err, stream.Close())
	}
	if r.status != nil {
		err = errors.Join(err, r.status.Close())
	}
	return errors.Join(err, r.command.log.Close(), guestenv.Enter(r.removePipes))
}

func (r *relay) removePipes() error {
	var err error
	for _, path := range r.command.pipePaths() {
		if removeErr := os.Remove(path); removeErr != nil && !errors.Is(removeErr, os.ErrNotExist) {
			err = errors.Join(err, removeErr)
		}
	}
	return err
}

func closeHolder(holder *os.File) error {
	if holder == nil {
		return nil
	}
	if err := holder.Close(); err != nil && !errors.Is(err, os.ErrClosed) {
		return err
	}
	return nil
}
