import os
import zipfile

src = "extension/build/chrome-mv3-prod"
dst = "site/AI-Assistant-Chrome.zip"

with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(src):
        for f in files:
            filepath = os.path.join(root, f)
            arcname = filepath
            zf.write(filepath, arcname)

print(f"{dst} created")
