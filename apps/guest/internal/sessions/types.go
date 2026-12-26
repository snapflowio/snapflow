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
	"io"
	"os/exec"
	"path/filepath"
	"sync"
	"sync/atomic"

	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/syncmap"
)

const (
	outputFileName  = "output.log"
	inputPipeName   = "input.pipe"
	stdoutPipeName  = "stdout.pipe"
	stderrPipeName  = "stderr.pipe"
	statusPipeName  = "status.pipe"
	commandFileName = "cmd.sh"
)

var (
	errSessionStarting = errors.New("the session shell is still starting")
	errSessionEnded    = errors.New("the session has ended because its shell exited (a command ran exit) or the session was deleted; create a new session")
)

type session struct {
	id           string
	dir          string
	commands     *syncmap.Map[string, *command]
	ended        <-chan struct{}
	cancel       context.CancelFunc
	mu           sync.Mutex
	stdinMu      sync.Mutex
	shell        *exec.Cmd
	stdin        io.Writer
	user         guestenv.User
	exitCode     *int
	logsReleased bool
	deleting     atomic.Bool
}

func (s *session) attach(shell *exec.Cmd, stdin io.Writer) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.shell = shell
	s.stdin = stdin
}

func (s *session) hasEnded() bool {
	select {
	case <-s.ended:
		return true
	default:
		return false
	}
}

func (s *session) recordShellExit(code int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.exitCode = &code
}

func (s *session) shellExitCode() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.exitCode == nil {
		return cancelledExit
	}
	return *s.exitCode
}

func (s *session) process() *exec.Cmd {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.shell
}

func (s *session) input() io.Writer {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.stdin
}

func (s *session) write(script string) error {
	stdin := s.input()
	if stdin == nil {
		return errSessionStarting
	}
	s.stdinMu.Lock()
	defer s.stdinMu.Unlock()
	_, err := io.WriteString(stdin, script)
	return err
}

type command struct {
	id                string
	text              string
	suppressInputEcho bool
	dir               string
	entrypoint        bool
	log               *markedLog
	finished          chan struct{}
	exitCode          int
	finishErr         error
}

func (c *command) outputPath() string {
	return filepath.Join(c.dir, outputFileName)
}

func (c *command) inputPath() string {
	return filepath.Join(c.dir, inputPipeName)
}

func (c *command) scriptPath() string {
	return filepath.Join(c.dir, commandFileName)
}

func (c *command) stdoutPath() string {
	return filepath.Join(c.dir, stdoutPipeName)
}

func (c *command) stderrPath() string {
	return filepath.Join(c.dir, stderrPipeName)
}

func (c *command) statusPath() string {
	return filepath.Join(c.dir, statusPipeName)
}

func (c *command) pipePaths() []string {
	return []string{c.stdoutPath(), c.stderrPath(), c.statusPath(), c.inputPath()}
}

func (c *command) echo(data string) error {
	_, err := io.WriteString(c.log.stream(stdoutMarker), data)
	return err
}

func (c *command) hasFinished() bool {
	select {
	case <-c.finished:
		return true
	default:
		return false
	}
}

func (c *command) recordedExitCode() *int {
	if !c.hasFinished() {
		return nil
	}
	exitCode := c.exitCode
	return &exitCode
}

func (c *command) complete(exitCode int, err error) {
	c.exitCode = exitCode
	c.finishErr = err
	close(c.finished)
}

type Command struct {
	ID       string
	Command  string
	ExitCode *int
}

type Session struct {
	ID       string
	Commands []Command
}

type Execution struct {
	Output    string
	Stdout    string
	Stderr    string
	ExitCode  int
	Truncated bool
}
