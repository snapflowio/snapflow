// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package microvm

import (
	"context"
	"errors"
	"fmt"
	"io"
	"path"
	"regexp"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/guest"
)

const (
	MaximumExecDuration      = 24 * time.Hour
	MaximumExecArguments     = 256
	MaximumExecArgumentBytes = 128*1024 - 1
	MaximumExecBytes         = 1 << 20
)

var execEnvironmentName = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]{0,127}$`)

type ExecRequest struct {
	Container string            `json:"container"`
	Command   []string          `json:"command"`
	Env       map[string]string `json:"env,omitempty"`
	User      string            `json:"user,omitempty"`
	Workdir   string            `json:"workdir,omitempty"`
	Timeout   time.Duration     `json:"timeout"`
}

type ExecStreams struct {
	Stdin  StreamSource
	Stdout io.Writer
	Stderr io.Writer
}

type StreamSource func(ctx context.Context, sink io.Writer) error

type ExecResult struct {
	ExitCode int  `json:"exitCode"`
	TimedOut bool `json:"timedOut,omitempty"`
}

func (r ExecRequest) Validate() error {
	if err := guest.ValidateContainerName(r.Container); err != nil {
		return err
	}
	if r.Timeout < time.Second || r.Timeout > MaximumExecDuration {
		return fmt.Errorf("command timeout %s is outside 1s-%s", r.Timeout, MaximumExecDuration)
	}
	if r.Workdir != "" && !path.IsAbs(r.Workdir) {
		return errors.New("command working directory must be absolute")
	}
	if strings.ContainsRune(r.User+r.Workdir, 0) {
		return errors.New("command user and working directory must not contain a NUL byte")
	}
	return r.validateSize()
}

func (r ExecRequest) validateSize() error {
	if len(r.Command) == 0 || r.Command[0] == "" || len(r.Command) > MaximumExecArguments {
		return fmt.Errorf("a command needs 1-%d arguments", MaximumExecArguments)
	}
	total := len(r.User) + len(r.Workdir)
	for _, argument := range r.Command {
		if len(argument) > MaximumExecArgumentBytes || strings.ContainsRune(argument, 0) {
			return fmt.Errorf("a command argument must stay within %d bytes and contain no NUL byte", MaximumExecArgumentBytes)
		}
		total += len(argument)
	}
	for name, value := range r.Env {
		if !execEnvironmentName.MatchString(name) || len(name)+len(value) >= MaximumExecArgumentBytes || strings.ContainsRune(value, 0) {
			return errors.New("the command environment contains an invalid variable")
		}
		total += len(name) + len(value)
	}
	if total > MaximumExecBytes {
		return fmt.Errorf("the command and its environment exceed %d bytes", MaximumExecBytes)
	}
	return nil
}
