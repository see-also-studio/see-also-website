# See, Also 2026 xmas site
Some notes for myself

## Split mp3 into segments
```
split -b 200k file.mp3 seg_
```

## Segments format in lyrics.json
```
"segments": ["seg_aa", "seg_ab", "seg_ac", "seg_ad", "seg_ae"]
```

## Convert images to webp
```
mkdir -p assets/images-webp && for f in assets/images/*.png; do
  magick "$f" -resize '800x800>' -quality 82 "assets/images-webp/$(basename "${f%.png}.webp")"
done
```
