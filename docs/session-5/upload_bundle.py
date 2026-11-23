from ftplib import FTP
import os

ftp = FTP('ftp.academixy.com')
ftp.login('sxndfomx', 'REDACTED_ROTATE_REQUIRED')

# Navigate to web root
ftp.cwd('public_html')

# Try to navigate to dist/assets
try:
    ftp.cwd('dist/assets')
except:
    print("Creating dist/assets directory structure...")
    try:
        ftp.mkd('dist')
    except:
        pass
    try:
        ftp.cwd('dist')
        ftp.mkd('assets')
    except:
        pass
    ftp.cwd('dist/assets')

# Upload the bundle
local_file = r'c:\Users\venda\OneDrive\Documents\GitHub\academixy\dist\assets\index-4o56YcKy.js'
with open(local_file, 'rb') as f:
    ftp.storbinary('STOR index-4o56YcKy.js', f)

print("✓ Successfully uploaded index-4o56YcKy.js")

# List files to confirm
files = ftp.nlst()
js_files = [f for f in files if f.endswith('.js')]
print(f"✓ Recent JS files in dist/assets: {sorted(js_files)[-3:]}")

ftp.quit()
