// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"context"
	"errors"
	"fmt"
	"os/exec"
	"runtime"
	"strings"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

const PrepareEngineCommand = "prepare-engine"

func PrepareEngine(ctx context.Context, profile deployment.Profile) (microvm.Isolation, error) {
	machine, err := config.Load(profile)
	if err != nil {
		return "", fmt.Errorf("load Snapflow configuration: %w", err)
	}
	isolation, err := state.SelectIsolation(machine.Machine.StateDirectory, machine.Runtime.DataDirectory)
	if err != nil || isolation != microvm.IsolationGVisor {
		return isolation, err
	}
	_, err = release.InstallGVisor(ctx, runtime.GOARCH, machine.Profile.ReleaseStateRoot)
	return isolation, err
}

func prepareReleaseEngine(ctx context.Context, profile config.Profile, command string) error {
	_, err := releaseCommand(ctx, profile, command, PrepareEngineCommand).Output()
	if failed, ok := errors.AsType[*exec.ExitError](err); ok {
		err = fmt.Errorf("%w: %s", err, strings.TrimSpace(string(failed.Stderr)))
	}
	if err != nil {
		return fmt.Errorf("prepare the isolation engine of the release: %w", err)
	}
	return nil
}

func releaseCommand(ctx context.Context, profile config.Profile, command, action string) *exec.Cmd {
	return exec.CommandContext(ctx, command, "release", action, "--profile", string(profile.Name))
}
