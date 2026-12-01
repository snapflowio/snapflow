// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package session

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/guest/internal/common"
	"github.com/snapflowio/guest/internal/sandbox"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	pipeMode         = 0o600
	exitCodeFileMode = 0o644
	statusEnding     = '\n'
)

type relay struct {
	command *command
	logger  *slog.Logger
	log     *guest.MarkedLog
	readers []*os.File
	holders []*os.File
	status  *os.File
	copied  sync.WaitGroup
}

func startRelay(created *command, user sandbox.User, logger *slog.Logger) (*relay, error) {
	if err := prepareCommand(created, user); err != nil {
		return nil, err
	}
	for _, path := range created.pipePaths() {
		if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
			return nil, fmt.Errorf("remove stale %s: %w", path, err)
		}
		if err := syscall.Mkfifo(path, pipeMode); err != nil {
			return nil, fmt.Errorf("create %s: %w", path, err)
		}
		if err := user.Own(path); err != nil {
			return nil, err
		}
	}
	logFile, err := os.OpenFile(created.outputPath(), os.O_WRONLY|os.O_APPEND, 0)
	if err != nil {
		return nil, fmt.Errorf("open command log: %w", err)
	}
	output := &relay{command: created, logger: logger, log: guest.NewMarkedLog(logFile, common.MaxCapturedOutputBytes)}
	created.attachLog(output.log)
	streams := []struct {
		path   string
		marker string
	}{
		{path: created.stdoutPath(), marker: stdoutMarker},
		{path: created.stderrPath(), marker: stderrMarker},
	}
	for _, stream := range streams {
		reader, err := output.openPipe(stream.path)
		if err != nil {
			return nil, errors.Join(err, output.release())
		}
		output.readers = append(output.readers, reader)
		output.copied.Go(func() { output.copy(reader, stream.marker) })
	}
	status, err := output.openPipe(created.statusPath())
	if err != nil {
		return nil, errors.Join(err, output.release())
	}
	output.status = status
	return output, nil
}

func (r *relay) openPipe(path string) (*os.File, error) {
	reader, err := os.OpenFile(path, os.O_RDONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		return nil, fmt.Errorf("open %s for reading: %w", path, err)
	}
	holder, err := os.OpenFile(path, os.O_WRONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("hold %s open: %w", path, err), reader.Close())
	}
	r.holders = append(r.holders, holder)
	return reader, nil
}

func (r *relay) copy(reader *os.File, marker string) {
	if _, err := io.Copy(r.log.Stream(marker), reader); err != nil {
		r.logger.Debug("Failed to relay command output", "commandId", r.command.id, "error", err)
	}
}

func (r *relay) finish(ended <-chan struct{}) {
	finished := make(chan struct{})
	go func() {
		select {
		case <-ended:
			r.abandonStatus()
		case <-finished:
		}
	}()
	exitCode, statusErr := r.readStatus()
	close(finished)
	err := r.release()
	if statusErr == nil {
		err = errors.Join(err, atomicfile.WriteFile(r.command.exitCodePath(), []byte(strconv.Itoa(exitCode)), exitCodeFileMode))
	} else if !errors.Is(statusErr, os.ErrDeadlineExceeded) {
		err = errors.Join(err, statusErr)
	}
	if err != nil {
		r.logger.Debug("Failed to finish command", "commandId", r.command.id, "error", err)
	}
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
	if err := r.status.SetReadDeadline(time.Now()); err != nil && !errors.Is(err, os.ErrClosed) {
		r.logger.Debug("Failed to stop waiting for the command exit status", "commandId", r.command.id, "error", err)
	}
}

func (r *relay) release() error {
	var err error
	for _, holder := range r.holders {
		err = errors.Join(err, holder.Close())
	}
	r.copied.Wait()
	for _, reader := range r.readers {
		err = errors.Join(err, reader.Close())
	}
	if r.status != nil {
		err = errors.Join(err, r.status.Close())
	}
	err = errors.Join(err, r.log.Close())
	for _, path := range r.command.pipePaths() {
		if removeErr := os.Remove(path); removeErr != nil && !errors.Is(removeErr, os.ErrNotExist) {
			err = errors.Join(err, removeErr)
		}
	}
	return err
}
