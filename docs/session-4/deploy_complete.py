from ftplib import FTP
import os

ftp = FTP('ftp.academixy.com')
ftp.login('sxndfomx', 'REDACTED_ROTATE_REQUIRED')

# Upload API fix to api/routes
print("Uploading API fix (api/routes/api.php)...")
api_file = r'c:\Users\venda\OneDrive\Documents\GitHub\academixy\api\routes\api.php'
ftp.cwd('public_html')
ftp.cwd('api')
ftp.cwd('routes')
with open(api_file, 'rb') as f:
    ftp.storbinary('STOR api.php', f)
print("✓ api.php uploaded")

# Upload new frontend bundle
print("\nUploading frontend bundle...")
ftp.cwd('/')
ftp.cwd('public_html')
ftp.cwd('dist')
ftp.cwd('assets')

# Delete old bundle
try:
    ftp.delete('index-4o56YcKy.js')
    print("✓ Deleted old bundle")
except:
    pass

# Upload new bundle
local_file = r'c:\Users\venda\OneDrive\Documents\GitHub\academixy\dist\assets\index-vj58kroi.js'
with open(local_file, 'rb') as f:
    ftp.storbinary('STOR index-vj58kroi.js', f)
print(f"✓ index-vj58kroi.js uploaded (1,873.52 KB)")

# Update index.html
print("\nUpdating index.html...")
ftp.cwd('../..')
html_file = r'c:\Users\venda\OneDrive\Documents\GitHub\academixy\dist\index.html'
ftp.delete('index.html')
with open(html_file, 'rb') as f:
    ftp.storbinary('STOR index.html', f)
print("✓ index.html updated with new bundle reference")

ftp.quit()
print("\n✅ Deployment complete! API fix + Frontend update deployed")
