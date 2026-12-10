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
	"cmp"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"runtime"
	"slices"
	"strings"
	"syscall"
	"time"

	"github.com/go-vgo/robotgo"
	"github.com/snapflowio/computer-use/plugin"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	bytesPerMegabyte          = 1 << 20
	processOutputMaxMegabytes = 1
	processOutputTailBytes    = processOutputMaxMegabytes * bytesPerMegabyte
	processOutputBackups      = 1
	processesAutoRestart      = true
	statusActive              = "active"
	statusPartial             = "partial"
	statusInactive            = "inactive"
)

var (
	errProcessNotRunning  = errors.New("process is not running")
	errComputerUseStopped = errors.New("computer use is not started")
)

func (c *ComputerUse) startAllProcesses() error {
	for _, process := range c.getProcessesByPriority() {
		go c.supervise(process)
		if err := waitForProcessReady(process, computerProcessReadyTimeout); err != nil {
			return fmt.Errorf("start %s: %w", process.Name, err)
		}
	}
	return nil
}

func waitForProcessReady(process *Process, timeout time.Duration) error {
	deadline := time.Now().Add(timeout)
	for {
		lastErr := processReadiness(process)
		if lastErr == nil {
			return nil
		}
		if time.Now().After(deadline) {
			return fmt.Errorf("readiness timed out after %s: %w", timeout, lastErr)
		}
		time.Sleep(computerProcessPollInterval)
	}
}

func processReadiness(process *Process) error {
	if !getProcessStatus(process).Running {
		return errProcessNotRunning
	}
	return process.Ready()
}

func (c *ComputerUse) getProcessesByPriority() []*Process {
	c.mu.RLock()
	defer c.mu.RUnlock()
	processes := make([]*Process, 0, len(c.processes))
	for _, process := range c.processes {
		processes = append(processes, process)
	}
	slices.SortFunc(processes, func(left, right *Process) int {
		return cmp.Compare(left.Priority, right.Priority)
	})
	return processes
}

func (c *ComputerUse) supervise(process *Process) {
	ctx, generation, done, started := beginGeneration(process)
	if !started {
		return
	}
	defer endGeneration(process, generation, done)
	backoff := reconnect.DefaultBackoff()
	for {
		startedAt := time.Now()
		runProcessOnce(ctx, process, generation)
		if !processShouldRestart(process, generation) {
			return
		}
		if time.Since(startedAt) >= computerProcessStableUptime {
			backoff.Reset()
		}
		delay := backoff.Next()
		slog.Warn("Restarting computer-use process", "process", process.Name, "delay", delay)
		if !reconnect.Wait(ctx, delay) {
			return
		}
	}
}

func beginGeneration(process *Process) (context.Context, uint64, chan struct{}, bool) {
	process.mu.Lock()
	defer process.mu.Unlock()
	if process.running {
		return nil, 0, nil, false
	}
	ctx, cancel := context.WithCancel(context.Background())
	process.running = true
	process.generation++
	process.done = make(chan struct{})
	process.cancel = cancel
	return ctx, process.generation, process.done, true
}

func endGeneration(process *Process, generation uint64, done chan struct{}) {
	process.mu.Lock()
	if process.generation == generation {
		process.running = false
		process.cmd = nil
		process.done = nil
		process.cancel = nil
	}
	process.mu.Unlock()
	close(done)
}

func runProcessOnce(ctx context.Context, process *Process, generation uint64) {
	slog.Info("Starting computer-use process", "process", process.Name)
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	command := exec.CommandContext(ctx, process.Command, process.Args...)
	command.SysProcAttr = &syscall.SysProcAttr{Setpgid: true, Pdeathsig: syscall.SIGKILL}
	command.Env = processEnvironment(process.Env)
	command.Cancel = func() error { return signalProcessGroup(command, syscall.SIGTERM) }
	command.Stdout = process.Output
	command.Stderr = process.Errors
	command.WaitDelay = computerProcessStopTimeout
	if err := command.Start(); err != nil {
		slog.Error("Failed to start computer-use process", "process", process.Name, "error", err)
		return
	}
	if !setProcessCommand(process, generation, command) {
		if err := errors.Join(signalProcessGroup(command, syscall.SIGKILL), command.Wait()); err != nil {
			slog.Debug("Canceled computer-use process exited", "process", process.Name, "error", err)
		}
		return
	}
	slog.Info("Computer-use process started", "process", process.Name, "pid", command.Process.Pid)
	waitErr := command.Wait()
	clearProcessCommand(process, generation, command)
	slog.Info("Computer-use process exited", "process", process.Name, "error", waitErr)
}

func processEnvironment(values map[string]string) []string {
	environmentByName := make(map[string]string, len(os.Environ())+len(values))
	for _, entry := range os.Environ() {
		if name, _, found := strings.Cut(entry, environmentSeparator); found && name != "" {
			environmentByName[name] = entry
		}
	}
	for key, value := range values {
		environmentByName[key] = key + environmentSeparator + value
	}
	environment := make([]string, 0, len(environmentByName))
	for _, entry := range environmentByName {
		environment = append(environment, entry)
	}
	slices.Sort(environment)
	return environment
}

func setProcessCommand(process *Process, generation uint64, command *exec.Cmd) bool {
	process.mu.Lock()
	defer process.mu.Unlock()
	if !process.running || process.generation != generation {
		return false
	}
	process.cmd = command
	return true
}

func clearProcessCommand(process *Process, generation uint64, command *exec.Cmd) {
	process.mu.Lock()
	defer process.mu.Unlock()
	if process.generation == generation && process.cmd == command {
		process.cmd = nil
	}
}

func processShouldRestart(process *Process, generation uint64) bool {
	process.mu.Lock()
	defer process.mu.Unlock()
	return process.running && process.generation == generation
}

func (c *ComputerUse) stop() error {
	slog.Info("Stopping computer-use processes")
	c.closeInputDisplay()
	processes := c.getProcessesByPriority()
	var stopErr error
	for index := len(processes) - 1; index >= 0; index-- {
		stopErr = errors.Join(stopErr, c.stopProcess(processes[index]))
	}
	c.atspiMu.Lock()
	if c.atspiConn != nil {
		if err := c.atspiConn.Close(); err != nil {
			stopErr = errors.Join(stopErr, fmt.Errorf("close accessibility bus: %w", err))
		}
		c.atspiConn = nil
	}
	c.atspiMu.Unlock()
	c.setA11yStatus(false)
	c.active = false
	return stopErr
}

func (c *ComputerUse) stopProcess(process *Process) error {
	process.mu.Lock()
	if !process.running {
		process.mu.Unlock()
		return nil
	}
	process.running = false
	process.generation++
	command, done, cancel := process.cmd, process.done, process.cancel
	process.cmd = nil
	process.done = nil
	process.cancel = nil
	process.mu.Unlock()

	slog.Info("Stopping computer-use process", "process", process.Name)
	cancel()
	gracefulTimer := time.NewTimer(computerProcessStopTimeout)
	defer gracefulTimer.Stop()
	select {
	case <-done:
		return nil
	case <-gracefulTimer.C:
	}
	killErr := signalProcessGroup(command, syscall.SIGKILL)
	killTimer := time.NewTimer(computerProcessKillTimeout)
	defer killTimer.Stop()
	select {
	case <-done:
		return killErr
	case <-killTimer.C:
		return errors.Join(killErr, fmt.Errorf("force-stop %s timed out after %s", process.Name, computerProcessKillTimeout))
	}
}

func signalProcessGroup(command *exec.Cmd, signal syscall.Signal) error {
	if command == nil || command.Process == nil {
		return nil
	}
	if err := syscall.Kill(-command.Process.Pid, signal); err != nil && !errors.Is(err, syscall.ESRCH) {
		return err
	}
	return nil
}

func (c *ComputerUse) processStatus() map[string]plugin.ProcessStatus {
	c.mu.RLock()
	processes := make(map[string]*Process, len(c.processes))
	for name, process := range c.processes {
		processes[name] = process
	}
	c.mu.RUnlock()
	status := make(map[string]plugin.ProcessStatus, len(processes)+1)
	for name, process := range processes {
		status[name] = getProcessStatus(process)
	}
	status[accessibilityBusName] = plugin.ProcessStatus{Running: c.cachedA11yAvailable()}
	return status
}

func (c *ComputerUse) GetProcessStatus() (map[string]plugin.ProcessStatus, error) {
	return c.processStatus(), nil
}

func getProcessStatus(process *Process) plugin.ProcessStatus {
	process.mu.Lock()
	defer process.mu.Unlock()
	status := plugin.ProcessStatus{Priority: process.Priority, AutoRestart: processesAutoRestart}
	if process.cmd != nil && process.cmd.Process != nil {
		if err := process.cmd.Process.Signal(syscall.Signal(0)); err == nil {
			pid := process.cmd.Process.Pid
			status.Running = true
			status.Pid = &pid
		}
	}
	return status
}

func (c *ComputerUse) lookupProcess(name string) (*Process, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	process, exists := c.processes[name]
	if !exists {
		return nil, fmt.Errorf("%s: %s", plugin.ProcessNotFoundMessage, name)
	}
	return process, nil
}

func (c *ComputerUse) IsProcessRunning(request *plugin.ProcessRequest) (bool, error) {
	if request.ProcessName == accessibilityBusName {
		return c.cachedA11yAvailable(), nil
	}
	process, err := c.lookupProcess(request.ProcessName)
	if err != nil {
		return false, err
	}
	return getProcessStatus(process).Running, nil
}

func (c *ComputerUse) RestartProcess(request *plugin.ProcessRequest) error {
	c.lifecycle.Lock()
	defer c.lifecycle.Unlock()
	process, err := c.lookupProcess(request.ProcessName)
	if err != nil {
		return err
	}
	if !c.started() {
		return errComputerUseStopped
	}
	if process.Name == kasmProcessName {
		c.closeInputDisplay()
	}
	if err := c.stopProcess(process); err != nil {
		return err
	}
	go c.supervise(process)
	if err := waitForProcessReady(process, computerProcessReadyTimeout); err != nil {
		return fmt.Errorf("restart %s: %w", process.Name, err)
	}
	return nil
}

func (c *ComputerUse) GetProcessLogs(request *plugin.ProcessRequest) (string, error) {
	return c.readProcessOutput(request.ProcessName, false)
}

func (c *ComputerUse) GetProcessErrors(request *plugin.ProcessRequest) (string, error) {
	return c.readProcessOutput(request.ProcessName, true)
}

func (c *ComputerUse) readProcessOutput(name string, stderr bool) (string, error) {
	process, err := c.lookupProcess(name)
	if err != nil {
		return "", err
	}
	path := process.Output.Filename
	if stderr {
		path = process.Errors.Filename
	}
	content, err := readOutputTail(path)
	if err != nil {
		return "", fmt.Errorf("read output for process %s: %w", name, err)
	}
	return content, nil
}

func readOutputTail(path string) (content string, err error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer func() {
		err = errors.Join(err, file.Close())
	}()
	info, err := file.Stat()
	if err != nil {
		return "", err
	}
	offset := max(info.Size()-processOutputTailBytes, 0)
	tail, err := io.ReadAll(io.NewSectionReader(file, offset, processOutputTailBytes))
	if err != nil {
		return "", err
	}
	return string(tail), nil
}

func (c *ComputerUse) GetStatus() (*plugin.ComputerUseStatusResponse, error) {
	stopped := len(c.stoppedProcesses())
	switch {
	case stopped == 0:
		return &plugin.ComputerUseStatusResponse{Status: statusActive}, nil
	case stopped < len(c.getProcessesByPriority()) || c.cachedA11yAvailable():
		return &plugin.ComputerUseStatusResponse{Status: statusPartial}, nil
	default:
		return &plugin.ComputerUseStatusResponse{Status: statusInactive}, nil
	}
}

func (c *ComputerUse) closeInputDisplay() {
	c.input.Lock()
	defer c.input.Unlock()
	robotgo.CloseMainDisplay()
}
