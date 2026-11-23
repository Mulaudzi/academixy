from ftplib import FTP
import os

ftp = FTP('ftp.academixy.com')
ftp.login('sxndfomx', 'REDACTED_ROTATE_REQUIRED')

# Delete old index.html if it exists
try:
    ftp.cwd('public_html')
    ftp.delete('index.html')
    print("✓ Deleted old index.html")
except:
    pass

# Upload new index.html
html_file = r'c:\Users\venda\OneDrive\Documents\GitHub\academixy\dist\index.html'
with open(html_file, 'rb') as f:
    ftp.storbinary('STOR index.html', f)
print("✓ Uploaded new index.html with bundle reference: index-4o56YcKy.js")

# Verify it's there
files = ftp.nlst()
if 'index.html' in files:
    print("✓ Verified index.html is on server")

ftp.quit()
print("\n✓ Cache-busting deployment complete!")
