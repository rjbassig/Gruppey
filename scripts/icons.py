"""Rasterize brand SVGs for macOS and Windows on a Mac with Pillow."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
from PIL import Image, ImageDraw, ImageOps

root = Path(__file__).resolve().parents[1]
icons = root / 'resources' / 'icons'
black = root / 'resources' / 'branding' / 'g-black.svg'

with TemporaryDirectory() as tmp:
    work = Path(tmp)
    subprocess.run(['qlmanage','-t','-s','1024','-o',tmp,str(icons/'icon.svg'),str(black)], check=True, capture_output=True)
    icon = Image.open(work/'icon.svg.png').convert('RGB')
    alpha = Image.new('L',icon.size)
    ImageDraw.Draw(alpha).rounded_rectangle((0,0,1023,1023),radius=224,fill=255)
    icon.putalpha(alpha)
    mark_alpha = ImageOps.invert(Image.open(work/'g-black.svg.png').convert('L')).point(lambda value: min(255,round(value*255/247)))
    tray = Image.new('RGBA',mark_alpha.size)
    tray.putalpha(mark_alpha)
    tray.resize((22,22),Image.Resampling.LANCZOS).save(icons/'trayTemplate.png')
    tray.resize((44,44),Image.Resampling.LANCZOS).save(icons/'trayTemplate@2x.png')
    icon.resize((512,512),Image.Resampling.LANCZOS).save(icons/'icon.png')
    icon.save(icons/'icon.ico',sizes=[(size,size) for size in (16,24,32,48,64,128,256)])
    iconset = work/'Gruppey.iconset'
    iconset.mkdir()
    for size in (16,32,128,256,512):
        for scale in (1,2):
            suffix = '@2x' if scale == 2 else ''
            icon.resize((size*scale,size*scale),Image.Resampling.LANCZOS).save(iconset/f'icon_{size}x{size}{suffix}.png')
    subprocess.run(['iconutil','-c','icns','-o',str(icons/'icon.icns'),str(iconset)],check=True)
    for size in (16,32,64,128,512):
        icon.resize((size,size),Image.Resampling.LANCZOS).save(icons/f'app-{size}.png')
