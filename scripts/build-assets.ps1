# Futtatás a repository gyökeréből, Windows PowerShellben. Nincs külső függőség.
Add-Type -AssemblyName System.Drawing
$assetRoot = Join-Path $PSScriptRoot '../assets'
$blue = [System.Drawing.ColorTranslator]::FromHtml('#1256cc')
foreach ($size in @(32,180,192,512)) {
  $bitmap = [System.Drawing.Bitmap]::new($size,$size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.Clear($blue)
  $scale = $size / 512.0
  $graphics.FillRectangle([System.Drawing.Brushes]::White,[float](116*$scale),[float](120*$scale),[float](280*$scale),[float](72*$scale))
  $graphics.FillRectangle([System.Drawing.Brushes]::White,[float](217*$scale),[float](192*$scale),[float](78*$scale),[float](222*$scale))
  $bitmap.Save((Join-Path $assetRoot "icon-$size.png"),[System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose()
  $bitmap.Dispose()
}
Copy-Item -LiteralPath (Join-Path $assetRoot 'icon-512.png') -Destination (Join-Path $assetRoot 'icon-maskable-512.png')
$shareBitmap = [System.Drawing.Bitmap]::new(1200,630)
$shareGraphics = [System.Drawing.Graphics]::FromImage($shareBitmap)
$shareGraphics.Clear($blue)
$shareGraphics.FillRectangle([System.Drawing.Brushes]::White,115,160,280,72)
$shareGraphics.FillRectangle([System.Drawing.Brushes]::White,216,232,78,222)
$titleFont = [System.Drawing.Font]::new('Arial',70,[System.Drawing.FontStyle]::Bold)
$captionFont = [System.Drawing.Font]::new('Arial',24)
$brandFont = [System.Drawing.Font]::new('Arial',16,[System.Drawing.FontStyle]::Bold)
$shareGraphics.DrawString('Tanuló',$titleFont,[System.Drawing.Brushes]::White,480,190)
$shareGraphics.DrawString('Egy kép. Egy válasz. Egy új siker.',$captionFont,[System.Drawing.Brushes]::White,486,320)
$shareGraphics.DrawString('D Í S Z K E R T E K',$brandFont,[System.Drawing.Brushes]::White,490,405)
$shareBitmap.Save((Join-Path $assetRoot 'share.png'),[System.Drawing.Imaging.ImageFormat]::Png)
$titleFont.Dispose(); $captionFont.Dispose(); $brandFont.Dispose()
$shareGraphics.Dispose(); $shareBitmap.Dispose()

$iconBitmap = [System.Drawing.Bitmap]::new((Join-Path $assetRoot 'icon-32.png'))
$icon = [System.Drawing.Icon]::FromHandle($iconBitmap.GetHicon())
$iconStream = [System.IO.File]::Create((Join-Path $assetRoot '../favicon.ico'))
$icon.Save($iconStream)
$iconStream.Dispose(); $icon.Dispose(); $iconBitmap.Dispose()
