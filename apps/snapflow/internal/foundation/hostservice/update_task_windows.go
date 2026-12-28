// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import (
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"

	"golang.org/x/sys/windows"
)

const (
	scheduler        = "schtasks.exe"
	taskNamespace    = "http://schemas.microsoft.com/windows/2004/02/mit/task"
	taskVersion      = "1.2"
	systemAccount    = "S-1-5-18"
	highestPrivilege = "HighestAvailable"
	updateInterval   = "PT15M"
	updateDelay      = "PT5M"
	updateTimeLimit  = "PT90M"
	scheduleStart    = "2026-01-01T00:00:00Z"
	ignoreNewRuns    = "IgnoreNew"
	definitionName   = "snapflow-update-*.xml"
	taskDirectory    = "Tasks"
)

type taskDefinition struct {
	XMLName   xml.Name      `xml:"Task"`
	Namespace string        `xml:"xmlns,attr"`
	Version   string        `xml:"version,attr"`
	Trigger   taskTrigger   `xml:"Triggers>TimeTrigger"`
	Principal taskPrincipal `xml:"Principals>Principal"`
	Settings  taskSettings  `xml:"Settings"`
	Command   string        `xml:"Actions>Exec>Command"`
	Arguments string        `xml:"Actions>Exec>Arguments"`
}

type taskTrigger struct {
	Interval    string `xml:"Repetition>Interval"`
	Start       string `xml:"StartBoundary"`
	Enabled     bool   `xml:"Enabled"`
	RandomDelay string `xml:"RandomDelay"`
}

type taskPrincipal struct {
	User     string `xml:"UserId"`
	RunLevel string `xml:"RunLevel"`
}

type taskSettings struct {
	MultipleInstances          string `xml:"MultipleInstancesPolicy"`
	DisallowStartIfOnBatteries bool   `xml:"DisallowStartIfOnBatteries"`
	StopIfGoingOnBatteries     bool   `xml:"StopIfGoingOnBatteries"`
	StartWhenAvailable         bool   `xml:"StartWhenAvailable"`
	Enabled                    bool   `xml:"Enabled"`
	ExecutionTimeLimit         string `xml:"ExecutionTimeLimit"`
}

func updateTask(command string, enabled bool) taskDefinition {
	return taskDefinition{
		Namespace: taskNamespace, Version: taskVersion,
		Trigger:   taskTrigger{Start: scheduleStart, Enabled: true, RandomDelay: updateDelay, Interval: updateInterval},
		Principal: taskPrincipal{User: systemAccount, RunLevel: highestPrivilege},
		Settings: taskSettings{
			MultipleInstances: ignoreNewRuns, StartWhenAvailable: true, Enabled: enabled, ExecutionTimeLimit: updateTimeLimit,
		},
		Command:   command,
		Arguments: windows.ComposeCommandLine([]string{updateCommand, profileFlag, productionProfile, scheduledFlag}),
	}
}

func installUpdateTask(ctx context.Context, command string, stdout, stderr io.Writer) (resultErr error) {
	enabled, err := updateTaskEnabled(ctx)
	if err != nil {
		return err
	}
	encoded, err := xml.Marshal(updateTask(command, enabled))
	if err != nil {
		return fmt.Errorf("encode the Snapflow update task: %w", err)
	}
	definition, err := os.CreateTemp("", definitionName)
	if err != nil {
		return fmt.Errorf("write the Snapflow update task: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, os.Remove(definition.Name())) }()
	if _, err := definition.Write(encoded); err != nil {
		return errors.Join(fmt.Errorf("write the Snapflow update task: %w", err), definition.Close())
	}
	if err := definition.Close(); err != nil {
		return fmt.Errorf("write the Snapflow update task: %w", err)
	}
	create := exec.CommandContext(ctx, scheduler, "/Create", "/TN", UpdateTimerUnit, "/XML", definition.Name(), "/F")
	create.Stdout, create.Stderr = stdout, stderr
	if err := create.Run(); err != nil {
		return fmt.Errorf("register the Snapflow update task: %w", err)
	}
	return nil
}

func switchUpdateTask(ctx context.Context, enabled bool) error {
	option := "/DISABLE"
	if enabled {
		option = "/ENABLE"
	}
	if output, err := exec.CommandContext(ctx, scheduler, "/Change", "/TN", UpdateTimerUnit, option).CombinedOutput(); err != nil {
		return fmt.Errorf("change the Snapflow update task: %s: %w", output, err)
	}
	return nil
}

func removeUpdateTask(ctx context.Context) (bool, error) {
	present, err := updateTaskPresent()
	if err != nil || !present {
		return false, err
	}
	if output, err := exec.CommandContext(ctx, scheduler, "/Delete", "/TN", UpdateTimerUnit, "/F").CombinedOutput(); err != nil {
		return true, fmt.Errorf("%s: %w", output, err)
	}
	return true, nil
}

func updateTaskEnabled(ctx context.Context) (bool, error) {
	present, err := updateTaskPresent()
	if err != nil || !present {
		return false, err
	}
	output, err := exec.CommandContext(ctx, scheduler, "/Query", "/TN", UpdateTimerUnit, "/XML").Output()
	if err != nil {
		return false, fmt.Errorf("read the Snapflow update task: %w", err)
	}
	var current taskDefinition
	if err := decodeTask(output, &current); err != nil {
		return false, fmt.Errorf("decode the Snapflow update task: %w", err)
	}
	return current.Settings.Enabled, nil
}

func updateTaskPresent() (bool, error) {
	system, err := windows.GetSystemDirectory()
	if err != nil {
		return false, fmt.Errorf("locate the Windows system directory: %w", err)
	}
	if _, err := os.Stat(filepath.Join(system, taskDirectory, UpdateTimerUnit)); errors.Is(err, os.ErrNotExist) {
		return false, nil
	} else if err != nil {
		return false, fmt.Errorf("inspect the Snapflow update task: %w", err)
	}
	return true, nil
}
