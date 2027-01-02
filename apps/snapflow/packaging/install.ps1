# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

function Initialize-SnapflowSettings {
	$defaultBaseUrl = 'https://github.com/snapflowio/snapflow/releases'
	$defaultReleasesApiUrl = 'https://api.github.com/repos/snapflowio/snapflow/releases?per_page=30'
	$defaultLatestApiUrl = 'https://api.github.com/repos/snapflowio/snapflow/releases/latest'
	$defaultScriptUrl = 'https://snapflow.io/install.ps1'
	$settings = @{
		BaseUrl          = $defaultBaseUrl
		ReleasesApiUrl   = $defaultReleasesApiUrl
		LatestApiUrl     = $defaultLatestApiUrl
		ScriptUrl        = $defaultScriptUrl
		Version          = ''
		Channel          = 'stable'
		Token            = ''
		TokenFile        = ''
		Relaunched       = $false
		MinimumBuild     = 22000
		MinimumFreeGiB   = 10
		BytesPerGiB      = 1073741824
		Architecture     = 'amd64'
		AddMachineUrl    = 'https://snapflow.io/dashboard/machines/add'
		Feature          = 'VirtualMachinePlatform'
		FeatureInstalled = 1
		HypervisorFeatures = @('VirtualMachinePlatform', 'Microsoft-Hyper-V-Hypervisor')
		DeviceGuardNamespace = 'root\Microsoft\Windows\DeviceGuard'
		VirtualizationBasedSecurityRunning = 2
		VirtualMachinePattern = 'QEMU|KVM|VMware|Xen|innotek|VirtualBox|Parallels|Virtual Machine|OpenStack|Google Compute|Amazon EC2|DigitalOcean|UpCloud|Hetzner'
		ElevatedLevelSid = 'S-1-16-12288'
		SystemSid        = '*S-1-5-18'
		AdministratorsSid = '*S-1-5-32-544'
		InstallFolder    = (Join-Path $env:ProgramFiles 'Snapflow')
		HistoryFilterVersion = '2.2.0'
		SaveAtExit       = 'SaveAtExit'
		SaveNothing      = 'SaveNothing'
		TaglineLead      = 'Your idle machines,'
		TaglineRest      = 'earning in USDC.'
		DocsAddress      = 'snapflow.io/docs'
		SceneColumns     = 78
		LogoColumns      = 46
		ExitUsage        = 2
		ExitUnsupported  = 3
		ExitRestart      = 3010
		ExitVerify       = 65
		ExitDownload     = 69
		ExitPermission   = 77
		ExitCancelled    = 1223
	}
	if ($env:SNAPFLOW_INSTALL_BASE_URL) { $settings.BaseUrl = $env:SNAPFLOW_INSTALL_BASE_URL }
	if ($env:SNAPFLOW_INSTALL_RELEASES_API_URL) { $settings.ReleasesApiUrl = $env:SNAPFLOW_INSTALL_RELEASES_API_URL }
	if ($env:SNAPFLOW_INSTALL_LATEST_API_URL) { $settings.LatestApiUrl = $env:SNAPFLOW_INSTALL_LATEST_API_URL }
	if ($env:SNAPFLOW_INSTALL_SCRIPT_URL) { $settings.ScriptUrl = $env:SNAPFLOW_INSTALL_SCRIPT_URL }
	if ($env:SNAPFLOW_VERSION) { $settings.Version = $env:SNAPFLOW_VERSION.Trim().TrimStart('v') }
	if ($env:SNAPFLOW_CHANNEL) { $settings.Channel = $env:SNAPFLOW_CHANNEL.Trim() }
	if ($env:SNAPFLOW_ENROLLMENT_TOKEN) { $settings.Token = $env:SNAPFLOW_ENROLLMENT_TOKEN.Trim() }
	if ($env:SNAPFLOW_ENROLLMENT_TOKEN_FILE) { $settings.TokenFile = $env:SNAPFLOW_ENROLLMENT_TOKEN_FILE }
	if ($env:SNAPFLOW_INSTALL_RELAUNCHED -eq '1') { $settings.Relaunched = $true }
	$settings
}

function Get-SnapflowColumns {
	if ($env:NO_COLOR -or [Console]::IsOutputRedirected -or -not $Host.UI.SupportsVirtualTerminal) { return 0 }
	$Host.UI.RawUI.WindowSize.Width
}

function Get-SnapflowScene {
	$colors = '10;10;10', '22;10;51', '54;25;107', '155;93;229', '199;165;244', '240;237;230'
	$pixels = @(
		'0000000000000000000000000000000055555550055500000000000000000000000000000000'
		'0000000000000000000000000000000055555550055500000000000000000000000000000000'
		'0000000000000000000000000000000055555550055500000000000000000000000000000000'
		'0000000000000000000000000000000000000000055500000000000000000000000000000000'
		'0010000000000000000010101010100000000000055500101010101010000000000000000000'
		'0100000000000000000001000101010055500100055500010101010000000000000000000000'
		'1010100000000000001010101011110055500110055500111011101010100000000000000010'
		'0001000100000000000101010101010055500000000000110101010100010000000000010001'
		'1010101010001010101011111111210055500000000000212111111111101010101010101010'
		'0100010001000001010101011111120055500555555500111111110101010100010001000100'
		'1010101010101010101111111121210055500555555500112121111111111010101010101010'
		'0001000100010001000101111112100055500555555500010001011101010001000100010001'
		'1010101010101010101010101121100000000000000000101010101111101010101010101010'
		'0000000000000000000000000000000000000001122333110100000000000000000000000000'
		'1010000000101010000000000010000000000011112134542121100000000010101000000010'
		'0000000000000000000000000000000000000101011323332211110100000000000000000000'
		'1000000010101000000010101000000011111111233333333321111111101000000010101010'
		'0000000000000000000000000000010111111233333434332211111111010000000000000000'
		'0010101000000000101010101111112121333343444443332121112111101010001010100000'
		'0000000000010101011101111112132322233334343323211111111101010101010100000000'
		'1010101011111111211121213343333333434343323233312121211111111111111010101010'
		'1101010111111211111123333333343444443323232323221212111111111111110101010101'
		'1111112121212121223232323233444444434343434332222221212121212121111111111111'
		'1111111211121123232222232333333334343444333323232322211212121111111111111101'
		'2121212121213333323333334332333344444343434344434332323232212121212121212111'
		'1212121112222223233434333323333333333333343434333333333323221212121212111111'
	)
	$escape = [char]0x1B
	$halfBlock = [char]0x2580
	for ($row = 0; $row -lt $pixels.Count; $row += 2) {
		$line = New-Object System.Text.StringBuilder ' '
		$previous = ''
		for ($column = 0; $column -lt $pixels[$row].Length; $column++) {
			$pair = "$($pixels[$row][$column])$($pixels[$row + 1][$column])"
			if ($pair -ne $previous) {
				$upper = $colors[[int]$pair.Substring(0, 1)]
				$lower = $colors[[int]$pair.Substring(1, 1)]
				[void]$line.Append("$escape[38;2;$upper;48;2;${lower}m")
				$previous = $pair
			}
			[void]$line.Append($halfBlock)
		}
		[void]$line.Append("$escape[0m")
		$line.ToString()
	}
}

function Write-SnapflowScene($Settings) {
	Write-Host ''
	Get-SnapflowScene | ForEach-Object { Write-Host $_ }
	Write-Host ''
	$details = "Windows (beta) $([char]0xB7) $($Settings.Channel) channel"
	$tagline = "  $($Settings.TaglineLead) $($Settings.TaglineRest)"
	Write-Host "  $($Settings.TaglineLead) " -NoNewline
	Write-Host $Settings.TaglineRest -ForegroundColor DarkGray -NoNewline
	Write-Host $details.PadLeft($Settings.SceneColumns - 2 - $tagline.Length) -ForegroundColor DarkGray
}

function Write-SnapflowLogo($Settings) {
	$upper = [char]0x2580
	$full = [char]0x2588
	$logo = "$upper$upper$upper $full", "$full   $upper", "$upper $upper$upper$upper"
	Write-Host ''
	Write-Host "  $($logo[0])   " -ForegroundColor Magenta -NoNewline
	Write-Host 'Snapflow ' -NoNewline
	Write-Host "installer for Windows (beta) $([char]0xB7) $($Settings.Channel)" -ForegroundColor DarkGray
	Write-Host "  $($logo[1])   " -ForegroundColor Magenta -NoNewline
	Write-Host "$($Settings.TaglineLead) $($Settings.TaglineRest)" -ForegroundColor DarkGray
	Write-Host "  $($logo[2])   $($Settings.DocsAddress)" -ForegroundColor Magenta
}

function Write-SnapflowBanner($Settings) {
	$columns = Get-SnapflowColumns
	if ($columns -ge $Settings.SceneColumns -and -not $Settings.Relaunched) {
		Write-SnapflowScene $Settings
	} elseif ($columns -ge $Settings.LogoColumns) {
		Write-SnapflowLogo $Settings
	} else {
		Write-Host 'snapflow' -ForegroundColor Magenta -NoNewline
		Write-Host " installer for Windows (beta) - $($Settings.Channel) channel"
	}
}

function Write-SnapflowStep([string]$Message) {
	Write-Host '  ok ' -ForegroundColor Green -NoNewline
	Write-Host $Message
}

function Write-SnapflowNote([string]$Message) {
	Write-Host "   .  $Message" -ForegroundColor DarkGray
}

function Write-SnapflowSection([string]$Message) {
	Write-Host ''
	Write-Host $Message -ForegroundColor Magenta
}

function Stop-SnapflowInstall([int]$Code, [string]$Message, [string[]]$Hints) {
	$failure = @{ SnapflowExitCode = $Code; Message = $Message; Hints = $Hints }
	throw $failure
}

function Test-SnapflowVersion([string]$Value) {
	$Value -match '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'
}

function Assert-SnapflowArguments($Settings) {
	if ($Settings.Channel -ne 'stable' -and $Settings.Channel -ne 'beta') {
		Stop-SnapflowInstall $Settings.ExitUsage "Unknown release channel: $($Settings.Channel)" @('Set SNAPFLOW_CHANNEL to stable or beta.')
	}
	if ($Settings.Version -and -not (Test-SnapflowVersion $Settings.Version)) {
		Stop-SnapflowInstall $Settings.ExitUsage "Invalid version: $($Settings.Version)" @('Set SNAPFLOW_VERSION to a release version such as 1.4.0, or leave it empty.')
	}
}

function Test-SnapflowElevated($Settings) {
	$groups = & "$env:SystemRoot\System32\whoami.exe" /groups /fo csv /nh
	[bool]($groups -like "*$($Settings.ElevatedLevelSid)*")
}

function Get-SnapflowArchitecture {
	if ($env:PROCESSOR_ARCHITEW6432) { return $env:PROCESSOR_ARCHITEW6432 }
	$env:PROCESSOR_ARCHITECTURE
}

function Get-SnapflowPowerShellPath {
	if ($env:PROCESSOR_ARCHITEW6432) {
		return Join-Path $env:SystemRoot 'Sysnative\WindowsPowerShell\v1.0\powershell.exe'
	}
	Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
}

function Assert-SnapflowPlatform($Settings) {
	if ($env:OS -ne 'Windows_NT') {
		Stop-SnapflowInstall $Settings.ExitUnsupported 'This installer is for Windows.' @('On Linux, choose Linux on the Add machine page and run that command instead.')
	}
	$architecture = Get-SnapflowArchitecture
	if ($architecture -eq 'ARM64') {
		Stop-SnapflowInstall $Settings.ExitUnsupported 'Snapflow does not run on ARM-based Windows PCs yet.' @('Use a PC with an Intel or AMD (x64) processor.')
	}
	if ($architecture -ne 'AMD64') {
		Stop-SnapflowInstall $Settings.ExitUnsupported "Snapflow needs 64-bit Windows on an Intel or AMD processor, not $architecture." @('Use a PC with 64-bit Windows 11.')
	}
	$system = Get-CimInstance -ClassName Win32_OperatingSystem
	$build = [int]$system.BuildNumber
	if ($build -lt $Settings.MinimumBuild) {
		Stop-SnapflowInstall $Settings.ExitUnsupported "$($system.Caption) (build $build) is too old for Snapflow." @('Snapflow needs Windows 11, or Windows Server 2025, or newer.', 'Update Windows in Settings > Windows Update, then run the command again.')
	}
	Write-SnapflowStep "$($system.Caption), build $build, 64-bit"
}

function Test-SnapflowOwnHypervisor($Settings) {
	foreach ($name in $Settings.HypervisorFeatures) {
		$feature = Get-CimInstance -ClassName Win32_OptionalFeature -Filter "Name='$name'"
		if ($feature.InstallState -eq $Settings.FeatureInstalled) { return $true }
	}
	$guard = Get-CimInstance -Namespace $Settings.DeviceGuardNamespace -ClassName Win32_DeviceGuard
	$guard.VirtualizationBasedSecurityStatus -eq $Settings.VirtualizationBasedSecurityRunning
}

function Assert-SnapflowVirtualization($Settings) {
	$computer = Get-CimInstance -ClassName Win32_ComputerSystem
	$processor = Get-CimInstance -ClassName Win32_Processor | Select-Object -First 1
	$virtualMachine = "$($computer.Manufacturer) $($computer.Model)" -match $Settings.VirtualMachinePattern
	if ($virtualMachine -and -not $processor.VMMonitorModeExtensions -and -not (Test-SnapflowOwnHypervisor $Settings)) {
		Stop-SnapflowInstall $Settings.ExitUnsupported 'This is a virtual machine without nested virtualization, so Snapflow cannot run on Windows here.' @(
			'Snapflow for Windows runs workloads in Hyper-V virtual machines. WSL 2 needs the same virtualization, and gVisor runs only on Linux.',
			'Turn on nested virtualization for this virtual machine, or ask the provider for a plan that has it, then run the command again.',
			'Or install Linux on this server and use the Linux install command, which can run workloads in gVisor containers with weaker isolation.'
		)
	}
	if ($computer.HypervisorPresent) {
		Write-SnapflowStep 'Virtualization is on'
		return
	}
	if (-not $processor.VMMonitorModeExtensions) {
		Stop-SnapflowInstall $Settings.ExitUnsupported "This processor ($($processor.Name.Trim())) does not support hardware virtualization." @('Snapflow runs workloads in virtual machines, so it needs a processor with Intel VT-x or AMD-V.')
	}
	if (-not $processor.VirtualizationFirmwareEnabled) {
		Stop-SnapflowInstall $Settings.ExitUnsupported 'Virtualization is turned off in this PC''s firmware (BIOS/UEFI).' @(
			'Restart the PC and open its firmware settings (often F2, F10, Del or Esc while it starts).',
			'Turn on Intel Virtualization Technology (VT-x) or AMD SVM Mode, save, and restart.',
			'Then run the command again.'
		)
	}
	Write-SnapflowStep 'The processor supports virtualization and it is on in the firmware'
}

function Assert-SnapflowDisk($Settings) {
	$disk = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DeviceID='$env:SystemDrive'"
	$freeGiB = '{0:N0}' -f ($disk.FreeSpace / $Settings.BytesPerGiB)
	if ($disk.FreeSpace -lt $Settings.MinimumFreeGiB * $Settings.BytesPerGiB) {
		Stop-SnapflowInstall $Settings.ExitUnsupported "Only $freeGiB GiB is free on $env:SystemDrive; Snapflow needs at least $($Settings.MinimumFreeGiB) GiB." @('Free some space, for example with Settings > System > Storage, then run the command again.')
	}
	Write-SnapflowStep "$freeGiB GiB free on $env:SystemDrive"
}

function ConvertTo-SnapflowLiteral([string]$Value) {
	"'" + ($Value -replace "'", "''") + "'"
}

function Invoke-SnapflowElevated($Settings) {
	Write-SnapflowSection 'Asking for administrator approval'
	Write-SnapflowNote 'Windows asks you to allow changes; choose Yes. The install continues in a new window.'
	$tokenFile = ''
	if ($Settings.Token) {
		$tokenFile = Join-Path $env:TEMP ('snapflow-enrollment-' + (Get-Random -Minimum 100000000 -Maximum 999999999))
		New-Item -ItemType File -Path $tokenFile | Out-Null
		Set-Content -LiteralPath $tokenFile -Value $Settings.Token -NoNewline -Encoding ASCII
	}
	$assignments = @(
		"`$env:SNAPFLOW_INSTALL_RELAUNCHED = '1'",
		"`$env:SNAPFLOW_CHANNEL = $(ConvertTo-SnapflowLiteral $Settings.Channel)",
		"`$env:SNAPFLOW_VERSION = $(ConvertTo-SnapflowLiteral $Settings.Version)",
		"`$env:SNAPFLOW_INSTALL_BASE_URL = $(ConvertTo-SnapflowLiteral $Settings.BaseUrl)",
		"`$env:SNAPFLOW_INSTALL_RELEASES_API_URL = $(ConvertTo-SnapflowLiteral $Settings.ReleasesApiUrl)",
		"`$env:SNAPFLOW_INSTALL_LATEST_API_URL = $(ConvertTo-SnapflowLiteral $Settings.LatestApiUrl)",
		"`$env:SNAPFLOW_INSTALL_SCRIPT_URL = $(ConvertTo-SnapflowLiteral $Settings.ScriptUrl)",
		"`$env:SNAPFLOW_ENROLLMENT_TOKEN_FILE = $(ConvertTo-SnapflowLiteral $tokenFile)",
		"Invoke-RestMethod -UseBasicParsing -Uri $(ConvertTo-SnapflowLiteral $Settings.ScriptUrl) | Invoke-Expression"
	)
	$command = $assignments -join '; '
	try {
		$process = Start-Process -FilePath (Get-SnapflowPowerShellPath) -Verb RunAs -Wait -PassThru -ArgumentList @(
			'-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $command
		)
	} catch {
		Stop-SnapflowInstall $Settings.ExitCancelled 'Administrator approval was not given, so nothing was installed.' @(
			'Run the command again and choose Yes when Windows asks.',
			'Or open PowerShell with Run as administrator and paste the command there.'
		)
	} finally {
		if ($tokenFile -and (Test-Path -LiteralPath $tokenFile)) {
			Remove-Item -LiteralPath $tokenFile -Force
		}
	}
	$process.ExitCode
}

function Read-SnapflowTokenFile($Settings) {
	if (-not $Settings.TokenFile) { return }
	if (Test-Path -LiteralPath $Settings.TokenFile) {
		$Settings.Token = (Get-Content -LiteralPath $Settings.TokenFile -Raw).Trim()
		Remove-Item -LiteralPath $Settings.TokenFile -Force
	}
	if (-not $Settings.Token) {
		Stop-SnapflowInstall $Settings.ExitPermission 'The enrollment key could not be handed to the administrator window.' @(
			'Open PowerShell with Run as administrator and paste the command there.'
		)
	}
}

function Enable-SnapflowVirtualMachinePlatform($Settings) {
	$feature = Get-WindowsOptionalFeature -Online -FeatureName $Settings.Feature
	if ($feature.State -eq 'Enabled') {
		Write-SnapflowStep 'Virtual Machine Platform is on'
		return
	}
	if ($feature.State -ne 'EnablePending') {
		Write-SnapflowNote 'Turning on Virtual Machine Platform, a Windows feature Snapflow needs (this can take a few minutes)'
		$result = Enable-WindowsOptionalFeature -Online -FeatureName $Settings.Feature -All -NoRestart
		if (-not $result.RestartNeeded) {
			Write-SnapflowStep 'Virtual Machine Platform is on'
			return
		}
	}
	Stop-SnapflowInstall $Settings.ExitRestart 'Virtual Machine Platform is turned on and Windows needs a restart to finish.' @(
		'Restart this PC, then paste the same command again; the install continues where it stopped.',
		'The enrollment key is not used yet, so it stays valid until it expires.'
	)
}

function Resolve-SnapflowVersion($Settings) {
	if ($Settings.Version) { return }
	$headers = @{ Accept = 'application/vnd.github+json' }
	if ($Settings.Channel -eq 'stable') {
		try {
			$latest = Invoke-RestMethod -UseBasicParsing -Headers $headers -Uri $Settings.LatestApiUrl
		} catch {
			Stop-SnapflowInstall $Settings.ExitDownload 'No stable Snapflow release is published yet, or GitHub could not be reached.' @(
				'Check the internet connection.',
				'To install a beta release, set $env:SNAPFLOW_CHANNEL = ''beta'' and run the command again.'
			)
		}
		$Settings.Version = ([string]$latest.tag_name).TrimStart('v')
	} else {
		try {
			$releases = Invoke-RestMethod -UseBasicParsing -Headers $headers -Uri $Settings.ReleasesApiUrl
		} catch {
			Stop-SnapflowInstall $Settings.ExitDownload 'The list of Snapflow releases could not be downloaded.' @('Check the internet connection and run the command again.')
		}
		$newest = $releases |
			Where-Object { -not $_.draft } |
			ForEach-Object { ([string]$_.tag_name).TrimStart('v') } |
			Where-Object { Test-SnapflowVersion $_ } |
			Sort-Object -Property { $parts = $_ -split '\.'; '{0:D9}.{1:D9}.{2:D9}' -f [int]$parts[0], [int]$parts[1], [int]$parts[2] } |
			Select-Object -Last 1
		if ($newest) { $Settings.Version = $newest }
	}
	if (-not (Test-SnapflowVersion $Settings.Version)) {
		Stop-SnapflowInstall $Settings.ExitDownload 'No Snapflow release for Windows is published yet.' @('Try again later.')
	}
}

function New-SnapflowWorkDirectory($Settings) {
	$path = Join-Path $env:SystemRoot ('Temp\snapflow-install-' + (Get-Random -Minimum 100000000 -Maximum 999999999))
	New-Item -ItemType Directory -Path $path | Out-Null
	& "$env:SystemRoot\System32\icacls.exe" $path /inheritance:r /grant:r "$($Settings.SystemSid):(OI)(CI)F" "$($Settings.AdministratorsSid):(OI)(CI)F" | Out-Null
	if ($LASTEXITCODE -ne 0) {
		Remove-Item -LiteralPath $path -Recurse -Force
		Stop-SnapflowInstall $Settings.ExitPermission 'A private folder for the download could not be created.' @('Run the command again from PowerShell with Run as administrator.')
	}
	$path
}

function Get-SnapflowRelease($Settings, [string]$Directory) {
	$ProgressPreference = 'SilentlyContinue'
	$archive = "snapflow-$($Settings.Version)-windows-$($Settings.Architecture).zip"
	$releaseUrl = "$($Settings.BaseUrl)/download/v$($Settings.Version)"
	$archivePath = Join-Path $Directory $archive
	$checksumsPath = Join-Path $Directory 'SHA256SUMS'
	Write-SnapflowNote "Downloading Snapflow $($Settings.Version), this can take a few minutes"
	try {
		Invoke-WebRequest -UseBasicParsing -Uri "$releaseUrl/$archive" -OutFile $archivePath
		Invoke-WebRequest -UseBasicParsing -Uri "$releaseUrl/SHA256SUMS" -OutFile $checksumsPath
	} catch {
		Stop-SnapflowInstall $Settings.ExitDownload "Snapflow $($Settings.Version) for Windows could not be downloaded." @(
			"Check the internet connection and that $releaseUrl/$archive exists."
		)
	}
	Write-SnapflowStep "Downloaded Snapflow $($Settings.Version)"
	$expected = ''
	foreach ($line in Get-Content -LiteralPath $checksumsPath) {
		$fields = $line.Trim() -split '\s+'
		if ($fields.Count -eq 2 -and ($fields[1] -eq $archive -or $fields[1] -eq "*$archive")) {
			$expected = $fields[0].ToLowerInvariant()
		}
	}
	if (-not $expected) {
		Stop-SnapflowInstall $Settings.ExitVerify "The release checksums do not list $archive." @('Do not install this download; try again later.')
	}
	$actual = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
	if ($actual -ne $expected) {
		Stop-SnapflowInstall $Settings.ExitVerify "The download of $archive is damaged or was changed." @("Expected SHA-256 $expected", "Received SHA-256 $actual", 'Do not install this download; try again later.')
	}
	Write-SnapflowStep 'Checksum verified'
	$extracted = Join-Path $Directory 'snapflow'
	Expand-Archive -LiteralPath $archivePath -DestinationPath $extracted
	$command = Join-Path $extracted 'snapflow.exe'
	if (-not (Test-Path -LiteralPath $command -PathType Leaf)) {
		Stop-SnapflowInstall $Settings.ExitVerify "$archive does not contain snapflow.exe." @('Do not install this download; try again later.')
	}
	$command
}

function Invoke-SnapflowEnroll($Settings, [string]$Command) {
	Write-SnapflowSection 'Enrolling this machine'
	if (-not $Settings.Token) {
		Write-SnapflowNote "No enrollment key was given; an enrolled machine keeps its enrollment. New machines need the command from $($Settings.AddMachineUrl)"
	}
	$previous = $env:SNAPFLOW_ENROLLMENT_TOKEN
	try {
		if ($Settings.Token) { $env:SNAPFLOW_ENROLLMENT_TOKEN = $Settings.Token }
		$null | & $Command enroll --channel $Settings.Channel
		$code = $LASTEXITCODE
	} finally {
		if ($previous) { $env:SNAPFLOW_ENROLLMENT_TOKEN = $previous } else { Remove-Item -Path Env:SNAPFLOW_ENROLLMENT_TOKEN -ErrorAction SilentlyContinue }
	}
	if ($code -ne 0) {
		Stop-SnapflowInstall $code 'Enrollment stopped; the messages above say what to fix.' @('Fix it, then paste the same command again.')
	}
}

function Remove-SnapflowTokenTraces($Settings) {
	if (-not $Settings.Token) { return }
	Remove-Item -Path Env:SNAPFLOW_ENROLLMENT_TOKEN -ErrorAction SilentlyContinue
	$readLine = Get-Module -Name PSReadLine | Select-Object -First 1
	if (-not $readLine -or $readLine.Version -ge $Settings.HistoryFilterVersion) { return }
	$options = Get-PSReadLineOption
	if ($options.HistorySaveStyle -eq $Settings.SaveAtExit) {
		Set-PSReadLineOption -HistorySaveStyle $Settings.SaveNothing
		Write-SnapflowNote 'This window no longer saves its command history, so the enrollment key is not written to disk when it closes.'
	}
	$path = $options.HistorySavePath
	if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { return }
	$token = $Settings.Token
	$lines = @(Get-Content -LiteralPath $path)
	$kept = @($lines | Where-Object { -not $_.Contains($token) })
	if ($kept.Count -eq $lines.Count) { return }
	Set-Content -LiteralPath $path -Value $kept -Encoding UTF8
	Write-SnapflowStep 'Removed the enrollment key from the PowerShell history file'
}

function Add-SnapflowToSessionPath($Settings) {
	$folder = Join-Path $Settings.InstallFolder 'current\bin'
	if (($env:Path -split ';') -notcontains $folder) { $env:Path = "$env:Path;$folder" }
}

function Install-Snapflow($Settings) {
	Write-SnapflowBanner $Settings
	Assert-SnapflowArguments $Settings
	Write-SnapflowSection 'Checking this PC'
	Assert-SnapflowPlatform $Settings
	Assert-SnapflowVirtualization $Settings
	Assert-SnapflowDisk $Settings
	if (-not (Test-SnapflowElevated $Settings)) {
		if ($Settings.Relaunched) {
			Stop-SnapflowInstall $Settings.ExitPermission 'The administrator window is not elevated.' @('Open PowerShell with Run as administrator and paste the command there.')
		}
		$code = Invoke-SnapflowElevated $Settings
		if ($code -eq $Settings.ExitRestart) {
			Stop-SnapflowInstall $code 'Windows needs a restart to finish turning on Virtual Machine Platform.' @('Restart this PC, then paste the same command again.')
		}
		if ($code -ne 0) {
			Stop-SnapflowInstall $code 'The install did not finish; the administrator window showed why.' @('Fix it, then paste the same command again.')
		}
		Remove-SnapflowTokenTraces $Settings
		Add-SnapflowToSessionPath $Settings
		Write-SnapflowSection 'Done: the administrator window finished the install.'
		return
	}
	Read-SnapflowTokenFile $Settings
	Enable-SnapflowVirtualMachinePlatform $Settings
	Write-SnapflowSection 'Downloading Snapflow'
	Resolve-SnapflowVersion $Settings
	$directory = New-SnapflowWorkDirectory $Settings
	try {
		$command = Get-SnapflowRelease $Settings $directory
		Invoke-SnapflowEnroll $Settings $command
	} finally {
		Remove-Item -LiteralPath $directory -Recurse -Force -ErrorAction SilentlyContinue
	}
	if (-not $Settings.Relaunched) { Remove-SnapflowTokenTraces $Settings }
	Add-SnapflowToSessionPath $Settings
	Write-SnapflowSection 'Snapflow is installed and runs as the Snapflow service.'
	Write-SnapflowNote 'Check it any time from PowerShell with Run as administrator: snapflow status'
}

function Start-SnapflowInstaller {
	$settings = Initialize-SnapflowSettings
	$code = 0
	try {
		Install-Snapflow $settings
	} catch {
		$failure = $_.TargetObject
		if ($failure -and $failure.SnapflowExitCode) {
			$code = $failure.SnapflowExitCode
			Write-Host ''
			Write-Host "  x  $($failure.Message)" -ForegroundColor Red
			foreach ($hint in $failure.Hints) {
				Write-Host "     -> $hint" -ForegroundColor DarkGray
			}
		} else {
			$code = 1
			Write-Host ''
			Write-Host "  x  $($_.Exception.Message)" -ForegroundColor Red
		}
	}
	if ($settings.Relaunched) {
		Write-Host ''
		Read-Host 'Press Enter to close this window' | Out-Null
		exit $code
	}
}

Start-SnapflowInstaller
