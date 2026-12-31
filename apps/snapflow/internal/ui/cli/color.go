// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package cli

import (
	"io"
	"os"
	"slices"
	"strings"

	"github.com/charmbracelet/colorprofile"
	"golang.org/x/term"
)

const (
	noColorVariable   = "NO_COLOR"
	colorTermVariable = "COLORTERM"
)

func ColorWriter(console *Console, environ []string, columns int) (io.Writer, bool) {
	output, isFile := console.Err.(*os.File)
	if !isFile || !console.Interactive || colorDisabled(environ) {
		return nil, false
	}
	width, _, err := term.GetSize(int(output.Fd()))
	if err != nil || width < columns {
		return nil, false
	}
	writer := colorprofile.NewWriter(output, environ)
	if writer.Profile <= colorprofile.ASCII || enableTerminalSequences(output) != nil {
		return nil, false
	}
	return writer, true
}

func colorDisabled(environ []string) bool {
	return slices.ContainsFunc(environ, func(entry string) bool {
		value, found := strings.CutPrefix(entry, noColorVariable+"=")
		return found && value != ""
	})
}
