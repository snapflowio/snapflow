// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package view

import (
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/snapflowio/snapflow/internal/ui/console/update"
)

func updateStepTitles() map[update.Step]string {
	return map[update.Step]string{
		update.StepRelease: text.UpdateStepRelease,
		update.StepGuest:   text.UpdateStepGuest,
		update.StepJobs:    text.UpdateStepJobs,
		update.StepRestart: text.UpdateStepRestart,
		update.StepReady:   text.UpdateStepReady,
		update.StepRestore: text.UpdateStepRestore,
	}
}

func UpdateStepStarted(step update.Step) string {
	title := updateStepTitles()[step]
	if step > update.StepReady {
		return title
	}
	return text.PhaseStep(int(step), int(update.StepReady)) + promptSuffix + title
}

func DownloadedFile(number, count int) string {
	return indent + text.DownloadFile(number, count)
}

func Waiting() string {
	return indent + text.Working
}
