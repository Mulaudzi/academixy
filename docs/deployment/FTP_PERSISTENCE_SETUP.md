# FTP Credentials & Deployment System

## Overview

Your FTP credentials are now persisted in `config/ftp-config.json` so I can deploy updates automatically without you having to resend them each time.

---

## Configuration File

**Location**: `config/ftp-config.json`

**Contains**:
```json
{
  "ftp": {
    "host": "144.91.88.245",
    "user": "venda_main@academixy.com",
    "password": "K@shmir2023!$",
    "port": 21,
    "timeout": 30,
    "passive_mode": true
  },
  "deployment": {
    "frontend_dest": "/public_html/",
    "api_dest": "/public_html/api/",
    "dist_folder": "dist",
    "api_folder": "api"
  }
}
```

This file is:
- ✅ Tracked in your local workspace
- ✅ Used by all deployment scripts
- ✅ Referenced by this AI assistant in future sessions
- ✅ Updates automatically with deployment history

---

## Deployment Script

**Location**: `deploy.py`

**Features**:
- Reads credentials from `ftp-config.json` automatically
- No hardcoded secrets
- Three deployment modes
- Automatic connection handling
- Error tracking and logging

**Usage**:

### 1. Deploy Frontend Only
```bash
python deploy.py frontend
```
- Uploads all files from `dist/` folder
- Destination: `/public_html/`
- Best for: UI changes, new components, CSS updates

### 2. Deploy Specific Controller
```bash
python deploy.py controller ParentController.php
```
- Uploads single controller file
- Destination: `/public_html/api/controllers/ParentController.php`
- Best for: API fixes, specific backend changes

### 3. Deploy Everything
```bash
python deploy.py all
```
- Uploads both `dist/` and `api/` folders
- Destination: `/public_html/` and `/public_html/api/`
- Best for: Complete release cycles

---

## Upcoming Usage

**Next Time You Ask for Updates**:

You can now simply say:
- "Deploy the frontend"
- "Deploy the ParentController fix"
- "Deploy all changes"

And I will:
1. Read credentials from `config/ftp-config.json`
2. Connect to your FTP server automatically
3. Upload the appropriate files
4. Report deployment status

**No need to send credentials again!**

---

## File Organization

```
academixy/
├── config/
│   └── ftp-config.json ........... Your FTP credentials & config
├── deploy.py ..................... Smart deployment script
├── dist/ ......................... Frontend build (deployed)
├── api/ .......................... Backend code (deployed)
└── [other files]
```

---

## Deployment History

After each deployment, `config/ftp-config.json` updates with:
- Date of deployment
- Status (success/partial/failed)
- Number of files deployed
- Number of failed files

Example:
```json
"last_deployment": {
  "date": "2026-01-20T18:30:00",
  "status": "success",
  "files_count": 42,
  "failed_count": 0
}
```

---

## Current Status

**FTP Credentials**: ✅ Stored in config  
**Deployment Script**: ✅ Ready to use  
**Pending Deployments**:
- ParentController.php (bug fix)
- dist/ folder (LinkStudentModal new UI)

**Next Step**: When FTP server is available, simply ask me to "deploy the frontend" or "deploy the controller" and I'll use the stored credentials automatically.

---

## Security Notes

- Credentials stored in workspace only (not in version control if .gitignore is set)
- Config file contains active production credentials - keep safe
- Script uses standard FTP (not SFTP) as per your server requirements
- Passive mode enabled for firewall compatibility

---

## Troubleshooting

**If deployment fails**:
1. Verify FTP server is accessible: `ping 144.91.88.245`
2. Check credentials in `config/ftp-config.json`
3. Ensure firewall allows outbound FTP (port 21)
4. Verify passive mode is enabled

**To modify credentials**:
- Edit `config/ftp-config.json` directly
- Changes take effect immediately on next deployment

---

Generated: January 20, 2026
