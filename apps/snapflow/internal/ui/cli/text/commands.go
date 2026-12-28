// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

import (
	"fmt"

	"github.com/snapflowio/common-go/pkg/deployment"

	"github.com/snapflowio/common-go/pkg/elevation"
)

const (
	Binary = "snapflow"
	Daemon = "daemon"
)

const (
	CommandEnroll      = elevation.CommandPrefix + "snapflow enroll --token-file -"
	CommandEnrollAgain = elevation.CommandPrefix + "snapflow enroll"
	ReinstallNote      = "; it reinstalls the verified release and keeps an existing enrollment " +
		"(a machine that is not enrolled yet also needs the key from the Add machine page)"
	CommandDoctorIsolation = elevation.CommandPrefix + "snapflow doctor --isolation"
	CommandDoctorBenchmark = elevation.CommandPrefix + "snapflow doctor --benchmark"
	profileFlag            = " --profile "

	DevelopmentBootstrapTask  = "moon run snapflow:dev-bootstrap"
	DevelopmentBenchmarkTask  = "moon run snapflow:cli -- doctor --benchmark --samples 20"
	DevelopmentServeTask      = "moon run snapflow:serve"
	DevelopmentDoctorTask     = "moon run snapflow:cli -- doctor"
	DevelopmentWindowsInstall = "snapflow release install --profile development --bundle "
)

func Run(command string) string {
	return "run `" + command + "`"
}

func ProfileCommand(command, profile string) string {
	if profile == string(deployment.Production) {
		return command
	}
	return command + profileFlag + profile
}

func NeedsRoot(command string) string {
	return fmt.Sprintf("`%s` manages the Snapflow service and its protected state, so "+rootDescription, command)
}

func ElevationHint(command string) string {
	return elevationHint + command
}

func HelpHint(commandPath string) string {
	return "see `" + commandPath + " --help`"
}
