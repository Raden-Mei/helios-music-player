param([Parameter(Mandatory=$true)][string]$OutputPath)
# Build the Helios application icon as a real multi-resolution Windows ICO.
# Small frames are 32-bit DIBs (BGRA + AND mask) so Explorer, WinForms and the
# taskbar can pick a native size instead of scaling a single PNG. Only the 256px
# frame uses PNG compression, as recommended by the Vista+ icon format.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing

function New-IconBitmap([int]$Size) {
    $bmp=[System.Drawing.Bitmap]::new($Size,$Size,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g=[System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.Clear([System.Drawing.Color]::Transparent)
        $g.SmoothingMode=[System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.PixelOffsetMode=[System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.CompositingQuality=[System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $margin=[int][Math]::Max(1,[Math]::Round($Size*0.03125,[MidpointRounding]::AwayFromZero))
        $d=$Size-2*$margin
        $r=[single][Math]::Round($d*0.19,[MidpointRounding]::AwayFromZero)
        $x=[single]$margin
        $y=[single]$margin
        $path=[System.Drawing.Drawing2D.GraphicsPath]::new()
        try {
            $path.AddArc($x,$y,2*$r,2*$r,180,90)
            $path.AddArc($x+$d-2*$r,$y,2*$r,2*$r,270,90)
            $path.AddArc($x+$d-2*$r,$y+$d-2*$r,2*$r,2*$r,0,90)
            $path.AddArc($x,$y+$d-2*$r,2*$r,2*$r,90,90)
            $path.CloseFigure()
            $rect=[System.Drawing.RectangleF]::new($x,$y,$d,$d)
            $top=[System.Drawing.Color]::FromArgb(255,38,38,39)
            $bottom=[System.Drawing.Color]::FromArgb(255,7,7,8)
            $brush=[System.Drawing.Drawing2D.LinearGradientBrush]::new($rect,$top,$bottom,[single]38)
            try { $g.FillPath($brush,$path) } finally { $brush.Dispose() }
            if ($Size -ge 32) {
                $rim=[System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(44,255,255,255),[single][Math]::Max(1,$Size/128))
                try { $g.DrawPath($rim,$path) } finally { $rim.Dispose() }
            }
        } finally { $path.Dispose() }

        # Geometric, centred Helios H. Pixel-snapped at 16/20px keeps both stems
        # and the crossbar clean; larger frames use an antialiased vector polygon
        # so every size is drawn at its native resolution, never upscaled.
        $white=[System.Drawing.Brushes]::White
        if ($Size -eq 16) {
            $g.SmoothingMode=[System.Drawing.Drawing2D.SmoothingMode]::None
            $g.PixelOffsetMode=[System.Drawing.Drawing2D.PixelOffsetMode]::Half
            $g.FillRectangle($white,4,4,2,8)
            $g.FillRectangle($white,10,4,2,8)
            $g.FillRectangle($white,6,7,4,2)
        } elseif ($Size -eq 20) {
            $g.SmoothingMode=[System.Drawing.Drawing2D.SmoothingMode]::None
            $g.PixelOffsetMode=[System.Drawing.Drawing2D.PixelOffsetMode]::Half
            $g.FillRectangle($white,5,5,3,10)
            $g.FillRectangle($white,12,5,3,10)
            $g.FillRectangle($white,8,9,4,2)
        } else {
            $cx=$Size/2.0
            $cy=$Size/2.0
            $hw=$d*0.50
            $hh=$d*0.535
            $stem=$d*0.155
            $bar=$d*0.145
            $xl=$cx-$hw/2.0
            $xr=$cx+$hw/2.0
            $yt=$cy-$hh/2.0
            $yb=$cy+$hh/2.0
            $ym1=$cy-$bar/2.0
            $ym2=$cy+$bar/2.0
            $points=[System.Drawing.PointF[]]@(
                [System.Drawing.PointF]::new($xl,$yt),
                [System.Drawing.PointF]::new($xl+$stem,$yt),
                [System.Drawing.PointF]::new($xl+$stem,$ym1),
                [System.Drawing.PointF]::new($xr-$stem,$ym1),
                [System.Drawing.PointF]::new($xr-$stem,$yt),
                [System.Drawing.PointF]::new($xr,$yt),
                [System.Drawing.PointF]::new($xr,$yb),
                [System.Drawing.PointF]::new($xr-$stem,$yb),
                [System.Drawing.PointF]::new($xr-$stem,$ym2),
                [System.Drawing.PointF]::new($xl+$stem,$ym2),
                [System.Drawing.PointF]::new($xl+$stem,$yb),
                [System.Drawing.PointF]::new($xl,$yb)
            )
            $g.FillPolygon($white,$points)
        }
    } finally {
        $g.Dispose()
    }
    return ,$bmp
}

function ConvertTo-IconDib([System.Drawing.Bitmap]$Bitmap) {
    $w=$Bitmap.Width
    $h=$Bitmap.Height
    $rect=[System.Drawing.Rectangle]::new(0,0,$w,$h)
    $locked=$Bitmap.LockBits($rect,[System.Drawing.Imaging.ImageLockMode]::ReadOnly,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
        $stride=$locked.Stride
        $pixels=[byte[]]::new($stride*$h)
        [System.Runtime.InteropServices.Marshal]::Copy($locked.Scan0,$pixels,0,$pixels.Length)
    } finally { $Bitmap.UnlockBits($locked) }

    $stream=[System.IO.MemoryStream]::new()
    $writer=[System.IO.BinaryWriter]::new($stream)
    try {
        $writer.Write([uint32]40)
        $writer.Write([int32]$w)
        $writer.Write([int32]($h*2))
        $writer.Write([uint16]1)
        $writer.Write([uint16]32)
        $writer.Write([uint32]0)
        $writer.Write([uint32]($w*$h*4))
        $writer.Write([int32]0)
        $writer.Write([int32]0)
        $writer.Write([uint32]0)
        $writer.Write([uint32]0)
        for ($row=$h-1;$row -ge 0;$row--) {
            $writer.Write($pixels,$row*$stride,$w*4)
        }
        $maskStride=[int]([Math]::Ceiling($w/32.0)*4)
        $mask=[byte[]]::new($maskStride*$h)
        for ($row=$h-1;$row -ge 0;$row--) {
            $rowOut=($h-1-$row)*$maskStride
            for ($col=0;$col -lt $w;$col++) {
                if ($pixels[$row*$stride+$col*4+3] -lt 128) {
                    $at=$rowOut+[int][Math]::Floor($col/8)
                    $mask[$at]=[byte]($mask[$at] -bor (0x80 -shr ($col % 8)))
                }
            }
        }
        $writer.Write($mask)
        $writer.Flush()
        return ,$stream.ToArray()
    } finally {
        $writer.Dispose()
        $stream.Dispose()
    }
}

$frames=New-Object System.Collections.Generic.List[object]
try {
    foreach ($size in @(16,20,24,32,40,48,64,128)) {
        $bmp=New-IconBitmap $size
        try {
            $bytes=ConvertTo-IconDib $bmp
            $frames.Add([pscustomobject]@{Size=$size;Bytes=$bytes;Png=$false})
        } finally { $bmp.Dispose() }
    }
    $bmp=New-IconBitmap 256
    try {
        $pngStream=[System.IO.MemoryStream]::new()
        try {
            $bmp.Save($pngStream,[System.Drawing.Imaging.ImageFormat]::Png)
            $frames.Add([pscustomobject]@{Size=256;Bytes=$pngStream.ToArray();Png=$true})
        } finally { $pngStream.Dispose() }
    } finally { $bmp.Dispose() }

    $dir=[System.IO.Path]::GetDirectoryName([System.IO.Path]::GetFullPath($OutputPath))
    if ($dir) { [System.IO.Directory]::CreateDirectory($dir) | Out-Null }
    $file=[System.IO.File]::Create($OutputPath)
    $writer=[System.IO.BinaryWriter]::new($file)
    try {
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]$frames.Count)
        $offset=6+16*$frames.Count
        foreach ($frame in $frames) {
            $dim=[byte]$(if ($frame.Size -eq 256) { 0 } else { $frame.Size })
            $writer.Write([byte]$dim)
            $writer.Write([byte]$dim)
            $writer.Write([byte]0)
            $writer.Write([byte]0)
            $writer.Write([uint16]1)
            $writer.Write([uint16]32)
            $writer.Write([uint32]$frame.Bytes.Length)
            $writer.Write([uint32]$offset)
            $offset+=$frame.Bytes.Length
        }
        foreach ($frame in $frames) { $writer.Write([byte[]]$frame.Bytes) }
        $writer.Flush()
    } finally {
        $writer.Dispose()
        $file.Dispose()
    }
    Get-Item -LiteralPath $OutputPath | Select-Object Name,Length,LastWriteTime
} finally {
    foreach ($frame in $frames) { $frame.Bytes=$null }
}
