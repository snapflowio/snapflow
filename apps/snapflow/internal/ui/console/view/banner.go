// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package view

import (
	"strings"

	"github.com/charmbracelet/x/ansi"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
)

const (
	bannerLogoTop    = "▀▀▀ █"
	bannerLogoMiddle = "█   ▀"
	bannerLogoBottom = "▀ ▀▀▀"
	bannerGap        = "   "
	bannerColor      = "#9b5de5"
	versionPrefix    = "v"
)

func Banner(version string) string {
	brand := ansi.NewStyle().ForegroundColor(ansi.HexColor(bannerColor))
	muted := ansi.NewStyle().Faint()
	return Lines(
		indent+brand.Styled(bannerLogoTop)+bannerGap+ansi.NewStyle().Bold().Styled(text.BannerName)+
			" "+muted.Styled(strings.TrimPrefix(version, versionPrefix)),
		indent+brand.Styled(bannerLogoMiddle)+bannerGap+muted.Styled(text.BannerTagline),
		indent+brand.Styled(bannerLogoBottom)+bannerGap+brand.Styled(text.BannerDocs),
	)
}
