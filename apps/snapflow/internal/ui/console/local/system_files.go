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

	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/systemd"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

const SystemFilesCommand = "system-files"

func InstallSystemFiles(ctx context.Context, stdout, stderr io.Writer) error {
	return systemd.InstallFiles(ctx, stdout, stderr)
}

func SyncActiveSystemFiles(ctx context.Context, profile config.Profile, log io.Writer) error {
	command := filepath.Join(profile.InstallationRoot, release.CurrentLinkName, filepath.FromSlash(release.CommandPath))
	installer := exec.CommandContext(ctx, command, "release", SystemFilesCommand, "--profile", string(profile.Name))
	installer.Stdout, installer.Stderr = log, log
	if err := installer.Run(); err != nil {
		return fmt.Errorf("install the active release's system files: %w", err)
	}
	return nil
}
