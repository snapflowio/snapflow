// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package console

import (
	"fmt"
	"strings"

	"github.com/charmbracelet/x/ansi"
	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/console/view"
	"github.com/spf13/cobra"
)

func (application *App) banner(command *cobra.Command) {
	if flag := command.Flags().Lookup(jsonFlag); flag != nil && flag.Value.String() == boolTrue {
		return
	}
	banner := view.Banner(application.cfg.Version)
	writer, colored := cli.ColorWriter(application.resolveConsole(), application.cfg.Environ, width(banner))
	if !colored {
		return
	}
	fmt.Fprintf(writer, "\n%s\n\n", banner)
}

func width(banner string) int {
	widest := 0
	for line := range strings.Lines(banner) {
		widest = max(widest, ansi.StringWidth(line))
	}
	return widest
}
