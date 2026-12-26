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

package computeruse

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sync"
	"time"

	"github.com/snapflowio/common-go/pkg/deployment"

	"github.com/godbus/dbus/v5"
	"github.com/snapflowio/computer-use/plugin"
	"gopkg.in/natefinch/lumberjack.v2"
)

const (
	configDirectoryMode    = 0o755
	snapflowDirectory      = ".snapflow"
	computerUseDirectory   = "computeruse"
	dbusAddressEnvironment = "DBUS_SESSION_BUS_ADDRESS"
	environmentSeparator   = "="
)

var errNotInitialized = errors.New("computer use is not initialized")

type Process struct {
	Name       string
	Command    string
	Args       []string
	Priority   int
	Env        map[string]string
	Output     *lumberjack.Logger
	Errors     *lumberjack.Logger
	Ready      func() error
	cmd        *exec.Cmd
	done       chan struct{}
	cancel     context.CancelFunc
	mu         sync.Mutex
	running    bool
	generation uint64
}

var _ plugin.ComputerUse = (*ComputerUse)(nil)

type ComputerUse struct {
	lifecycle   sync.Mutex
	input       sync.Mutex
	initialized bool
	active      bool

	typingMu   sync.Mutex
	typing     context.Context
	stopTyping context.CancelFunc

	processes map[string]*Process
	mu        sync.RWMutex
	configDir string

	atspiMu   sync.Mutex
	atspiConn *dbus.Conn

	a11yStatusMu        sync.Mutex
	a11yStatusRunning   bool
	a11yStatusCheckedAt time.Time
}

func (c *ComputerUse) Initialize() error {
	c.lifecycle.Lock()
	defer c.lifecycle.Unlock()
	if c.initialized {
		return nil
	}
	homeDir, err := os.UserHomeDir()
	if err != nil {
		return fmt.Errorf("get home directory: %w", err)
	}
	configDir := filepath.Join(homeDir, snapflowDirectory, computerUseDirectory)
	if err := os.MkdirAll(configDir, configDirectoryMode); err != nil {
		return fmt.Errorf("create computer-use config directory: %w", err)
	}
	processes, err := desktopProcesses(homeDir, configDir)
	if err != nil {
		return err
	}
	c.mu.Lock()
	c.configDir = configDir
	c.processes = processes
	c.mu.Unlock()
	c.allowTyping()
	c.initialized = true
	return nil
}

func (c *ComputerUse) Start() error {
	c.lifecycle.Lock()
	defer c.lifecycle.Unlock()
	if !c.initialized {
		return errNotInitialized
	}
	display := deployment.EnvironmentOr(displayEnvironment, defaultDesktopDisplay)
	if err := os.Setenv(displayEnvironment, display); err != nil {
		return fmt.Errorf("configure display environment: %w", err)
	}
	if err := os.Setenv(dbusAddressEnvironment, dbusSessionAddress(c.configDir)); err != nil {
		return fmt.Errorf("configure D-Bus session environment: %w", err)
	}
	c.active = true
	if err := c.startAllProcesses(); err != nil {
		return errors.Join(err, c.stop())
	}
	c.invalidateA11yStatus()
	if failed := c.stoppedProcesses(); len(failed) > 0 {
		return errors.Join(fmt.Errorf("computer-use processes failed to start: %v", failed), c.stop())
	}
	return nil
}

func (c *ComputerUse) started() bool {
	return c.active
}

func (c *ComputerUse) stoppedProcesses() []string {
	var stopped []string
	for _, process := range c.getProcessesByPriority() {
		if !getProcessStatus(process).Running {
			stopped = append(stopped, process.Name)
		}
	}
	return stopped
}

func (c *ComputerUse) Stop() error {
	c.lifecycle.Lock()
	defer c.lifecycle.Unlock()
	return c.stop()
}
