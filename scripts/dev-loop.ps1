Set-Location -LiteralPath "C:\Users\Admin\efficiency"
$env:Path = "C:\Program Files\nodejs;" + $env:Path
$Host.UI.RawUI.WindowTitle = "Efficiency Vite 1234"
$vite = "C:\Users\Admin\efficiency\node_modules\vite\bin\vite.js"
while ($true) {
  & node $vite --host 127.0.0.1 --port 1234 --strictPort
  Start-Sleep -Seconds 2
}
