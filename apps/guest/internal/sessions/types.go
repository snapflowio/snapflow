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

	"github.com/snapflowio/guest/internal/sandbox"
	"github.com/snapflowio/guest/internal/syncmap"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	outputFileName   = guest.LogOutputFile
	exitCodeFileName = guest.LogExitCodeFile
	inputPipeName    = "input.pipe"
	stdoutPipeName   = "stdout.pipe"
	stderrPipeName   = "stderr.pipe"
	statusPipeName   = "status.pipe"
	commandFileName  = "cmd.sh"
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
	shell        *exec.Cmd
	stdin        io.Writer
	user         sandbox.User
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

func (s *session) write(script string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.stdin == nil {
		return errSessionStarting
	}
	_, err := io.WriteString(s.stdin, script)
	return err
}

type command struct {
	id                string
	text              string
	suppressInputEcho bool
	dir               string
	mu                sync.Mutex
	exitCode          *int
	log               *guest.MarkedLog
	finished          chan struct{}
	finishErr         error
}

func (c *command) outputPath() string {
	return filepath.Join(c.dir, outputFileName)
}

func (c *command) exitCodePath() string {
	return filepath.Join(c.dir, exitCodeFileName)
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

func (c *command) attachLog(log *guest.MarkedLog) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.log = log
}

func (c *command) echo(data string) error {
	c.mu.Lock()
	log := c.log
	c.mu.Unlock()
	if log == nil {
		return nil
	}
	_, err := io.WriteString(log.Stream(stdoutMarker), data)
	return err
}

func (c *command) truncated() bool {
	c.mu.Lock()
	log := c.log
	c.mu.Unlock()
	return log != nil && log.Truncated()
}

func (c *command) recordedExitCode() *int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.exitCode
}

func (c *command) recordExitCode(code int) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.exitCode = &code
}

func (c *command) complete(err error) {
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
	CommandID string
	Output    string
	Stdout    string
	Stderr    string
	ExitCode  int
	Truncated bool
}
