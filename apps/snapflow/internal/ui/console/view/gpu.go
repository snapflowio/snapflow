// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package view

import (
	"fmt"
	"math"
	"slices"
	"strconv"
	"strings"

	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const mebibytesPerGibibyte = 1024

func GPU(machine apiclient.MachineGpu, profile string) string {
	lines := []string{Header(text.GPUTitle, profile), ""}
	if len(machine.Cards) == 0 {
		return Lines(append(lines, indent+text.GPUNone)...)
	}
	if machine.OfferProblem != nil {
		lines = append(lines, Failure(offerProblem(*machine.OfferProblem), ""), "")
	}
	rent := text.GPURentOff
	if machine.RentGpu {
		rent = text.GPURentOn
	}
	lines = append(lines, Row(text.LabelRentGPU, rent))
	if slices.ContainsFunc(machine.Cards, func(card apiclient.MachineGpuCard) bool { return card.DrawsScreen }) {
		schedule := text.GPURentAlways
		if machine.RentGpuOnlyWhenIdle {
			schedule = text.GPURentWhenIdle
		}
		lines = append(lines, Row(text.LabelRentScreenGPU, schedule))
	}
	for index := range machine.Cards {
		lines = append(lines, cardRows(index+1, &machine.Cards[index], &machine)...)
	}
	return Lines(lines...)
}

func offerProblem(problem apiclient.GpuOfferProblem) string {
	if problem == apiclient.GpuOfferProblemMixedModels {
		return text.GPUMixedModels
	}
	return text.GPUUnsupportedModel
}

func cardRows(number int, card *apiclient.MachineGpuCard, machine *apiclient.MachineGpu) []string {
	details := []string{card.Name}
	if card.MemoryMiB > 0 {
		details = append(details, fmt.Sprintf("%d GiB", int(math.Round(float64(card.MemoryMiB)/mebibytesPerGibibyte))))
	}
	if card.Connection == apiclient.GpuConnectionShared {
		details = append(details, text.GPUShared)
	} else {
		details = append(details, text.GPUDedicated)
	}
	description := strings.Join(details, ", ") + ": " + cardState(card, machine)
	rows := []string{Row(strconv.Itoa(number), description)}
	if card.DrawsScreen {
		rows = append(rows, Row("", text.GPUDrawsScreen))
	}
	if card.Reason != nil {
		rows = append(rows, Row("", *card.Reason))
	}
	return rows
}

func cardState(card *apiclient.MachineGpuCard, machine *apiclient.MachineGpu) string {
	offered := machine.RentGpu && !card.Stopped
	switch card.State {
	case apiclient.GpuCardStateRented:
		if card.WorkloadId == nil {
			return text.GPUStateTesting
		}
		if !offered {
			return text.GPUFinishing
		}
		return text.GPUStateRented
	case apiclient.GpuCardStateFree:
		if !offered {
			return text.GPUStopped
		}
		if card.DrawsScreen && machine.RentGpuOnlyWhenIdle && machine.HostPresent {
			return text.GPUWaitingForIdle
		}
		return text.GPUStateFree
	case apiclient.GpuCardStateCleaning:
		return text.GPUStateCleaning
	case apiclient.GpuCardStateQuarantined:
		return text.GPUStateQuarantined
	default:
		if !offered {
			return text.GPUStopped
		}
		return text.GPUStateUnavailable
	}
}
