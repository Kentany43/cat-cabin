[CmdletBinding()]
param([ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9_-]*$')][string] $BundleName = 'release-win-x64')

$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$framework = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'
$wpf = Join-Path $framework 'WPF'
$compiler = Join-Path $framework 'csc.exe'
$sdk = Join-Path $project 'native\sdk'
$dist = Join-Path $project 'dist'
$bundle = Join-Path $dist $BundleName
$output = Join-Path $dist 'CatCabin-Setup-x64.exe'
$payload = Join-Path $dist 'payload.zip'
$icon = Join-Path $project 'app\assets\cat.ico'
New-Item -ItemType Directory -Force -Path $bundle | Out-Null

function Invoke-Compiler([string[]] $arguments) {
    & $compiler @arguments
    if ($LASTEXITCODE -ne 0) { throw "C# compilation failed ($LASTEXITCODE)." }
}

$wpfReferences = @(
    "/r:$(Join-Path $wpf 'WindowsBase.dll')",
    "/r:$(Join-Path $wpf 'PresentationCore.dll')",
    "/r:$(Join-Path $wpf 'PresentationFramework.dll')",
    '/r:System.Xaml.dll',
    '/r:System.Web.Extensions.dll',
    "/r:$(Join-Path $sdk 'Microsoft.Web.WebView2.Core.dll')",
    "/r:$(Join-Path $sdk 'Microsoft.Web.WebView2.Wpf.dll')"
)
$common = @('/nologo','/utf8output','/codepage:65001','/target:winexe','/platform:x64','/optimize+',"/win32icon:$icon")
$recordStore = Join-Path $project 'native\Records.cs'
Invoke-Compiler ($common + $wpfReferences + @("/out:$(Join-Path $bundle 'CatCabin.exe')",(Join-Path $project 'native\Cabin.cs'),$recordStore))
$sdkFiles = @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll')
foreach ($file in $sdkFiles) { Copy-Item -LiteralPath (Join-Path $sdk $file) -Destination $bundle }
Copy-Item -LiteralPath (Join-Path $sdk 'LICENSE.txt') -Destination (Join-Path $bundle 'WebView2-LICENSE.txt')
Copy-Item -LiteralPath (Join-Path $project 'app') -Destination $bundle -Recurse -Force
Copy-Item -LiteralPath (Join-Path $project 'README.md') -Destination $bundle
Compress-Archive -Path (Join-Path $bundle '*') -DestinationPath $payload -CompressionLevel Optimal -Force
Invoke-Compiler ($common + @('/r:System.Windows.Forms.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:Microsoft.CSharp.dll','/r:System.Web.Extensions.dll',"/resource:$payload,CabinPayload","/out:$output",(Join-Path $project 'native\Setup.cs'),$recordStore))
Get-Item -LiteralPath $output
