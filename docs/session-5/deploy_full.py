from ftplib import FTP
import os

ftp = FTP('ftp.academixy.com')
ftp.login('sxndfomx', 'REDACTED_ROTATE_REQUIRED')
ftp.cwd('public_html/dist/assets')

# Upload CSS and JS files
dist_assets = r'c:\Users\venda\OneDrive\Documents\GitHub\academixy\dist\assets'

# Get list of files
files_to_upload = []
for filename in os.listdir(dist_assets):
    if filename.endswith(('.js', '.css', '.map')):
        files_to_upload.append(filename)

print(f"Uploading {len(files_to_upload)} files to dist/assets/...")

for filename in sorted(files_to_upload):
    local_path = os.path.join(dist_assets, filename)
    try:
        with open(local_path, 'rb') as f:
            ftp.storbinary(f'STOR {filename}', f)
        print(f"✓ {filename} ({os.path.getsize(local_path) / 1024:.1f} KB)")
    except Exception as e:
        print(f"✗ {filename}: {e}")

# Also upload index.html
ftp.cwd('..')
html_file = r'c:\Users\venda\OneDrive\Documents\GitHub\academixy\dist\index.html'
with open(html_file, 'rb') as f:
    ftp.storbinary('STOR index.html', f)
print(f"✓ index.html")

ftp.quit()
print("\n✓ Deployment complete!")
