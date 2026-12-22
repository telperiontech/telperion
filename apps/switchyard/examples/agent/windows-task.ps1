# Windows: runs the agent as a scheduled task from the start of the machine.
# Put switchyard-agent.exe and the token (agent.token) in $dir, set the two
# addresses, then run this once in an administrator PowerShell.
$dir = 'C:\Program Files\switchyard-agent'

[Environment]::SetEnvironmentVariable('SWITCHYARD_URL', 'https://switchyard-agents.example.com', 'Machine')
[Environment]::SetEnvironmentVariable('SWITCHYARD_RUNSCALER_URL', 'http://127.0.0.1:8080/healthz', 'Machine')
[Environment]::SetEnvironmentVariable('SWITCHYARD_AGENT_TOKEN_FILE', "$dir\agent.token", 'Machine')

# Only administrators and the system read the token (by SID: group names are localized).
icacls "$dir\agent.token" /inheritance:r /grant '*S-1-5-32-544:F' '*S-1-5-18:R' | Out-Null

# The defaults would stop the task on battery and after three days.
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'switchyard-agent' -Force -Settings $settings `
  -Action (New-ScheduledTaskAction -Execute "$dir\switchyard-agent.exe") `
  -Trigger (New-ScheduledTaskTrigger -AtStartup) `
  -Principal (New-ScheduledTaskPrincipal -UserId 'S-1-5-18' -LogonType ServiceAccount)
Start-ScheduledTask -TaskName 'switchyard-agent'
