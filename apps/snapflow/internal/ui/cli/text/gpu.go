// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

import "github.com/snapflowio/common-go/pkg/elevation"

const (
	GPUTitle            = "GPUs"
	GPURentOn           = "on"
	GPURentOff          = "off"
	GPUNone             = "Snapflow found no NVIDIA GPU on this machine"
	GPUUnsupportedModel = "one of the GPUs is not supported, so the machine is offered without its GPUs"
	GPUMixedModels      = "the GPUs are different models, so the machine is offered without its GPUs"
	GPUDrawsScreen      = "draws your screen, interruptible work only"
	GPUStopped          = "not rented out"
	GPUFinishing        = "finishing its work, then stops"
	GPUStateFree        = "free"
	GPUStateRented      = "rented"
	GPUStateTesting     = "being tested by Snapflow"
	GPUStateCleaning    = "cleaning"
	GPUStateQuarantined = "needs attention"
	GPUStateUnavailable = "unavailable"
	GPUShared           = "shared card"
	GPUDedicated        = "dedicated card"
	GPUStopConfirm      = "This stops the interruptible work on the GPU now. Continue?"
	LabelRentGPU        = "Rent my GPU"
	LabelRentScreenGPU  = "Screen card"
	GPURentWhenIdle     = "rented only while nobody uses this computer"
	GPURentAlways       = "rented also while you use this computer"
	GPUWaitingForIdle   = "waiting until nobody uses this computer"
)

func HelpGPU() Help {
	return Help{
		Use:   "gpu",
		Short: "Show this machine's GPUs, or start and stop renting them",
		Long: `GPU lists the NVIDIA GPUs of this machine with their state. Its commands are the
same controls as on the machine's page in the dashboard.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow gpu`,
	}
}

func HelpGPUOn() Help {
	return Help{
		Use:   "on",
		Short: "Turn on renting of this machine's GPUs",
		Long: `On offers the GPUs of this machine. While it is on, the machine takes only GPU
work from customers.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow gpu on`,
	}
}

func HelpGPUIdle() Help {
	return Help{
		Use:   "idle",
		Short: "Rent the GPU that draws your screen only while nobody uses this computer",
		Long: `Idle offers the GPU that draws your screen once nobody has used this computer for
ten minutes. When you return, its work is stopped. Other GPUs are not affected.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow gpu idle`,
	}
}

func HelpGPUAlways() Help {
	return Help{
		Use:   "always",
		Short: "Rent the GPU that draws your screen also while you use this computer",
		Long: `Always keeps the GPU that draws your screen on offer while you use this computer.
Games and other programs then share it with a customer and can run slower.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow gpu always`,
	}
}

func HelpGPUOff() Help {
	return Help{
		Use:     "off",
		Short:   "Turn off renting of this machine's GPUs",
		Long:    `Off takes no new GPU work. Work that is running may finish.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow gpu off`,
	}
}

func HelpGPURent() Help {
	return Help{
		Use:     "rent [number]",
		Short:   "Start renting a GPU again",
		Long:    `Rent offers a GPU again after finish or stop. The number comes from "snapflow gpu" and is needed only with several GPUs.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow gpu rent`,
	}
}

func HelpGPUFinish() Help {
	return Help{
		Use:     "finish [number]",
		Short:   "Let the work on a GPU finish, then stop renting it",
		Long:    `Finish takes no new work on the GPU. What runs now keeps running until its customer stops it.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow gpu finish`,
	}
}

func HelpGPUStop() Help {
	return Help{
		Use:   "stop [number]",
		Short: "Stop the interruptible work on a GPU now and stop renting it",
		Long: `Stop ends interruptible work with a normal stop signal. On-demand work is never
stopped this way; use finish for it.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow gpu stop`,
	}
}
