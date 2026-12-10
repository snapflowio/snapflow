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
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"time"

	"github.com/snapflowio/common-go/pkg/deployment"

	"github.com/snapflowio/common-go/pkg/guestspec"
	"gopkg.in/natefinch/lumberjack.v2"
)

const (
	computerProcessReadyTimeout = 30 * time.Second
	computerProcessPollInterval = 100 * time.Millisecond
	computerProbeDialTimeout    = 250 * time.Millisecond
	computerProcessStableUptime = 30 * time.Second
	computerProcessStopTimeout  = 5 * time.Second
	computerProcessKillTimeout  = 2 * time.Second
	kasmWebRoot                 = "/usr/share/kasmvnc/www"
	kasmWebClientEntryPoint     = "index.html"
	kasmExecutableName          = "Xkasmvnc"
	displayEnvironment          = "DISPLAY"
	defaultDesktopDisplay       = ":0"
	desktopResolution           = "1024x768"
	kasmProcessName             = "kasmvnc"
	desktopProcessName          = "xfce4"
	desktopSessionCommand       = "/usr/bin/startxfce4"
	desktopColorDepth           = "24"
	dbusProcessName             = "dbus"
	dbusDaemonCommand           = "dbus-daemon"
	dbusSocketName              = "bus"
	dbusSocketAddressPrefix     = "unix:path="
	dbusPriority                = 50
	kasmPriority                = 100
	desktopPriority             = 200
	logSuffix                   = ".log"
	errorSuffix                 = ".err"
	homeEnvironment             = "HOME"
	userEnvironment             = "USER"
	desktopPublicIP             = "127.0.0.1"
	desktopLoopbackInterface    = "127.0.0.1"
	defaultSandboxUser          = "root"
)

func desktopProcesses(homeDir, configDir string) (map[string]*Process, error) {
	display := deployment.EnvironmentOr(displayEnvironment, defaultDesktopDisplay)
	user := deployment.EnvironmentOr(guestspec.SandboxUserEnvironment, defaultSandboxUser)
	kasmVNCPath, err := findKasmVNC(kasmWebRoot)
	if err != nil {
		return nil, fmt.Errorf("KasmVNC desktop is required: %w", err)
	}
	kasmPassword, err := newKasmPasswordSync(kasmPasswordSyncConfig{Source: hostDesktopCredential(), ConfigDir: configDir})
	if err != nil {
		return nil, fmt.Errorf("provision KasmVNC password file: %w", err)
	}
	desktopWebPort := strconv.Itoa(guestspec.DesktopPort)
	dbusSocket := filepath.Join(configDir, dbusSocketName)
	processes := map[string]*Process{}
	processes[dbusProcessName] = &Process{
		Name:     dbusProcessName,
		Command:  dbusDaemonCommand,
		Args:     []string{"--session", "--nofork", "--address=" + dbusSessionAddress(configDir)},
		Priority: dbusPriority,
		Ready:    unixSocketReadyProbe(dbusSocket),
		Env: map[string]string{
			homeEnvironment: homeDir,
			userEnvironment: user,
		},
		Output: processOutput(filepath.Join(configDir, dbusProcessName+logSuffix)),
		Errors: processOutput(filepath.Join(configDir, dbusProcessName+errorSuffix)),
	}
	processes[kasmProcessName] = &Process{
		Name:    kasmProcessName,
		Command: kasmVNCPath,
		Args: []string{
			display,
			"-geometry", desktopResolution,
			"-depth", desktopColorDepth,
			"-interface", desktopLoopbackInterface,
			"-websocketPort", desktopWebPort,
			"-httpd", kasmWebRoot,
			"-publicIP", desktopPublicIP,
			"-KasmPasswordFile", kasmPassword.PasswordFile(),
			"-SecurityTypes", "None",
		},
		Priority: kasmPriority,
		Ready:    httpReadyProbe(desktopWebPort, kasmPassword.Credential),
		Env: map[string]string{
			displayEnvironment: display,
			homeEnvironment:    homeDir,
			userEnvironment:    user,
		},
		Output: processOutput(filepath.Join(configDir, kasmProcessName+logSuffix)),
		Errors: processOutput(filepath.Join(configDir, kasmProcessName+errorSuffix)),
	}
	processes[desktopProcessName] = &Process{
		Name:     desktopProcessName,
		Command:  desktopSessionCommand,
		Priority: desktopPriority,
		Ready:    desktopSessionReady,
		Env: map[string]string{
			displayEnvironment: display,
			homeEnvironment:    homeDir,
			userEnvironment:    user,
		},
		Output: processOutput(filepath.Join(configDir, desktopProcessName+logSuffix)),
		Errors: processOutput(filepath.Join(configDir, desktopProcessName+errorSuffix)),
	}
	slog.Info("Using KasmVNC browser desktop", "command", kasmVNCPath, "websocket_port", desktopWebPort)
	return processes, nil
}

func processOutput(path string) *lumberjack.Logger {
	return &lumberjack.Logger{Filename: path, MaxSize: processOutputMaxMegabytes, MaxBackups: processOutputBackups}
}

func dbusSessionAddress(configDir string) string {
	return dbusSocketAddressPrefix + filepath.Join(configDir, dbusSocketName)
}

func findKasmVNC(webRoot string) (string, error) {
	info, err := os.Stat(webRoot)
	if err != nil {
		return "", fmt.Errorf("inspect KasmVNC web root: %w", err)
	}
	if !info.IsDir() {
		return "", fmt.Errorf("KasmVNC web root %s is not a directory", webRoot)
	}
	entryPoint := filepath.Join(webRoot, kasmWebClientEntryPoint)
	entryPointInfo, err := os.Stat(entryPoint)
	if err != nil {
		return "", fmt.Errorf("inspect KasmVNC web client entry point: %w", err)
	}
	if !entryPointInfo.Mode().IsRegular() {
		return "", fmt.Errorf("KasmVNC web client entry point %s is not a regular file", entryPoint)
	}
	path, err := exec.LookPath(kasmExecutableName)
	if err != nil {
		return "", fmt.Errorf("find KasmVNC executable: %w", err)
	}
	return path, nil
}
