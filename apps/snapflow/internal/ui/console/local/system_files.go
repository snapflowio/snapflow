// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"context"
	"fmt"
	"io"
	"os/exec"
	"path/filepath"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

const SystemFilesCommand = "system-files"

func InstallSystemFiles(ctx context.Context, profile config.Profile, version string, stdout, stderr io.Writer) error {
	machine, err := config.Load(profile.Name)
	if err != nil {
		return fmt.Errorf("load Snapflow configuration: %w", err)
	}
	isolation, err := state.SelectIsolation(machine.Machine.StateDirectory, machine.Runtime.DataDirectory)
	if err != nil {
		return err
	}
	installation := systemInstallation(profile, version)
	installation.ContainerIsolation = isolation == microvm.IsolationGVisor
	return hostservice.InstallFiles(ctx, installation, stdout, stderr)
}

func systemInstallation(profile config.Profile, version string) hostservice.Installation {
	return hostservice.Installation{Root: profile.InstallationRoot, Command: activeCommand(profile), Version: version}
}

func activeCommand(profile config.Profile) string {
	return filepath.Join(profile.InstallationRoot, release.CurrentLinkName, filepath.FromSlash(release.CommandPath()))
}

func SyncActiveSystemFiles(ctx context.Context, profile config.Profile, log io.Writer) error {
	installer := exec.CommandContext(ctx, activeCommand(profile), "release", SystemFilesCommand, "--profile", string(profile.Name))
	installer.Stdout, installer.Stderr = log, log
	if err := installer.Run(); err != nil {
		return fmt.Errorf("install the active release's system files: %w", err)
	}
	return nil
}
