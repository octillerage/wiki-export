import { execFile } from 'node:child_process';
import { join } from 'node:path';

// Only activate the Explorer window that has the exported file selected.
// Paths travel through the child environment, never through PowerShell code.
const activate=String.raw`
$ErrorActionPreference='Stop'
Add-Type -Namespace WikiExport -Name Window -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool IsIconic(System.IntPtr h);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool ShowWindowAsync(System.IntPtr h,int cmd);
'@
$shell=New-Object -ComObject Shell.Application
$file=$env:WIKI_EXPORT_REVEAL
$folder=[IO.Path]::GetDirectoryName($file)
for ($attempt=0; $attempt -lt 24; $attempt++) {
	foreach ($window in $shell.Windows()) {
		try {
			if ($window.Document.Folder.Self.Path -ne $folder) {continue}
			$selected=$window.Document.SelectedItems()
			if ($selected.Count -ne 1 -or $selected.Item(0).Path -ne $file) {continue}
			$handle=[IntPtr]$window.HWND
			if ([WikiExport.Window]::IsIconic($handle)) {
				[void][WikiExport.Window]::ShowWindowAsync($handle,9)
				Start-Sleep -Milliseconds 80
			}
			[void][WikiExport.Window]::SetForegroundWindow($handle)
			if ([WikiExport.Window]::GetForegroundWindow() -eq $handle) {exit 0}
		} catch {continue}
	}
	Start-Sleep -Milliseconds 100
}
exit 1
`;

export function focusExplorer(path:string, fallback:()=>void) {
	if (process.platform!=='win32' || !process.env.SystemRoot) return;
	const exe=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
	execFile(exe,['-NoProfile','-NonInteractive','-Command',activate],{
		env:{...process.env,WIKI_EXPORT_REVEAL:path},windowsHide:true,timeout:7000,
	},error=>{if (error) fallback();});
}
