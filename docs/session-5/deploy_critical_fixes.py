#!/usr/bin/env python3
"""
Deploy Critical API Fixes and Frontend
Fixes: StudentController SQL, ParentController linkStudent, routes, health check
"""

import ftplib
import os
import sys
from pathlib import Path

# FTP Configuration
FTP_HOST = "sxndfomx.ftp.files.hosting.com"
FTP_USER = "sxndfomx"
FTP_PASS = "REDACTED_ROTATE_REQUIRED"
FTP_REMOTE_DIR = "/academixy/public_html"

# Local paths
PROJECT_ROOT = Path(__file__).parent
API_DIR = PROJECT_ROOT / "api"
DIST_DIR = PROJECT_ROOT / "dist"

files_to_deploy = [
    # API Controllers
    ("api/controllers/StudentController.php", "/api/controllers/StudentController.php"),
    ("api/controllers/ParentController.php", "/api/controllers/ParentController.php"),
    ("api/routes/api.php", "/api/routes/api.php"),
    
    # Frontend bundle
    ("dist/index.html", "/index.html"),
    ("dist/assets/index-vj58kroi.js", "/assets/index-vj58kroi.js"),
    ("dist/assets/index-DcVRU8gc.css", "/assets/index-DcVRU8gc.css"),
]

def upload_file(ftp, local_path, remote_path):
    """Upload a file via FTP"""
    try:
        if not os.path.exists(local_path):
            print(f"  ✗ File not found: {local_path}")
            return False
        
        with open(local_path, 'rb') as f:
            ftp.storbinary(f'STOR {remote_path}', f)
        print(f"  ✓ Uploaded: {remote_path}")
        return True
    except Exception as e:
        print(f"  ✗ Error uploading {remote_path}: {e}")
        return False

def main():
    try:
        print("=" * 60)
        print("CRITICAL API FIXES DEPLOYMENT")
        print("=" * 60)
        print("\nConnecting to FTP server...")
        
        ftp = ftplib.FTP(FTP_HOST, FTP_USER, FTP_PASS)
        print(f"✓ Connected to {FTP_HOST}")
        
        print("\nDeploying files...")
        success_count = 0
        
        for local, remote in files_to_deploy:
            local_full = PROJECT_ROOT / local
            if upload_file(ftp, str(local_full), remote):
                success_count += 1
        
        ftp.quit()
        
        print("\n" + "=" * 60)
        print(f"Deployment Summary: {success_count}/{len(files_to_deploy)} files deployed")
        print("=" * 60)
        
        if success_count == len(files_to_deploy):
            print("\n✓ All critical fixes deployed successfully!")
            print("\nFixed Issues:")
            print("  • StudentController: SQL syntax error in show() method")
            print("  • StudentController: JOIN query with invalid u.email reference")
            print("  • ParentController: Missing student_parent_code field")
            print("  • Routes: Added missing /dashboard, /settings, /analytics endpoints")
            print("  • Routes: Fixed PUT route matching")
            return 0
        else:
            print("\n✗ Some files failed to deploy")
            return 1
            
    except Exception as e:
        print(f"\n✗ Deployment failed: {e}")
        return 1

if __name__ == "__main__":
    sys.exit(main())
