# Academixy Testing Quick Reference Card

## 🚀 Quick Start (2 minutes)

### Run Full Tests
1. **Developer Tools** → **Automated Test Dashboard**
2. Click **Run All Tests** (Play icon)
3. Wait ~5 minutes for completion
4. Review results

### Check Specific Issue
1. Open **Automated Test Dashboard**
2. Use filter dropdown to select test category
3. Look for ❌ FAIL or ⚠️ WARN
4. Click error to see suggested fix

### Test Specific Role
1. **Developer Tools** → **Test Agent**
2. Select role from dropdown
3. Click **Start Tests**
4. Wait for completion
5. Export report

---

## 📊 Test Categories Quick Reference

| Category | Tests | Purpose | Time |
|---|---|---|---|
| **API Health** | 3 | Backend running? | 10s |
| **Auth** | 4 | Login working? | 20s |
| **CRUD** | 8 | Data endpoints? | 30s |
| **Database** | 5 | Data saved? | 15s |
| **Security** | 6 | Permissions OK? | 25s |
| **Frontend** | 4 | Browser OK? | 10s |
| **Performance** | 5 | Fast enough? | 30s |
| **Role Access** | 2 | Roles working? | 15s |
| **Workflows** | 3 | Full flows OK? | 45s |
| **Persistence** | 5 | Data sticks? | 30s |
| **Rendering** | 4 | Pages work? | 20s |

**Total Run Time:** ~4-5 minutes for all tests

---

## 🎯 Common Issues & Quick Fixes

### "NaN" showing in numbers
```
Symptom: Dashboard shows "NaN%" for attendance
File: Look in useDashboard.ts
Fix: Add isFinite() check before calculations
Example: const pct = isFinite(n) ? n.toFixed(0) : "0"
```

### "Cannot read property of undefined"
```
Symptom: Error when accessing nested data
Files: Any page reading API data
Fix: Add nullability check
Example: obj?.nested?.value ?? "N/A"
```

### "Permission Denied" (403)
```
Symptom: User can't access page/endpoint
Files: Check AuthMiddleware.php
Fix: Verify user role has permission
Check: RBACMiddleware validates access
```

### "Data not saving"
```
Symptom: Form saves but data disappears on refresh
Check: Is school_id being passed?
Fix: Add school_id to request body
File: Backend controllers require school_id
```

### "Page loads forever"
```
Symptom: Page shows loading spinner endlessly
Check: API endpoint responding?
Debug: Use API Tester to test endpoint directly
Fix: Check backend logs for errors
```

---

## 🧪 Test Execution Patterns

### Quick Sanity Check (5 min)
1. Run "API Health" tests
2. Run "Auth" tests
3. Run "Frontend" tests
4. ✅ If all pass = system is OK

### Full Verification (30 min)
1. Run all Automated Tests
2. Run Test Agent for each role
3. Check for ❌ or ⚠️ marks
4. Review failed test suggestions
5. ✅ If < 5% failures = ready

### Feature Testing (60 min)
1. Select "Workflows" category
2. Run student enrollment workflow
3. Run grade submission workflow
4. Run payment workflow
5. ✅ If all complete = feature works

### Role Testing (40 min per role)
1. Test Agent → Select role
2. Select "Full Mode"
3. Watch execution
4. Export report
5. Review access permissions

---

## 🔍 Test Result Interpretation

```
✅ PASS
  └─ Feature works correctly
  └─ No action needed
  
⚠️ WARN  
  └─ Feature works but may have issues
  └─ Review details
  └─ May need optimization
  
❌ FAIL
  └─ Feature is broken
  └─ Check suggested fix
  └─ Use details to debug
  └─ Jump to code file
  
⏭️ SKIP
  └─ Test couldn't run
  └─ Check test conditions
  └─ May need test data
```

---

## 🛠️ Tools Overview

### Automated Test Dashboard
- **What:** Run 40+ automated tests
- **When:** Every deployment, after changes
- **Time:** 4-5 minutes
- **Output:** ✅/❌/⚠️ results with suggestions
- **Best for:** Quick system verification

### Test Agent
- **What:** Test system as specific role
- **When:** After role permission changes
- **Time:** 5-60 minutes (depends on mode)
- **Output:** Detailed test report
- **Best for:** Role-based access verification

### API Tester
- **What:** Manually test individual endpoints
- **When:** Debugging specific API issues
- **Time:** 1 minute per endpoint
- **Output:** Request/response details
- **Best for:** API debugging

### Schema Editor
- **What:** View database structure
- **When:** Understanding data relationships
- **Time:** N/A (reference tool)
- **Output:** Table structure visualization
- **Best for:** Database understanding

---

## 📝 Reporting Issues

### Copy Error Details
1. Find failing test in dashboard
2. Click **Copy** button (📋)
3. Paste into error report

### Complete Error Report Should Include
```
- Test Name: [what failed]
- Category: [which category]
- Error: [exact error message]
- Suggested Fix: [recommended solution]
- Reproduction: [steps to reproduce]
- Environment: [what system]
```

### Report Template
```
ISSUE REPORT
Title: [Brief description]
Severity: [Critical/High/Medium/Low]

Description:
[What's broken]

Reproduction Steps:
1. [Step 1]
2. [Step 2]
3. [Step 3]

Expected: [What should happen]
Actual: [What actually happens]

Error Details:
[Copy from test dashboard]

Environment: [Prod/Dev, Browser, etc]
```

---

## 💡 Pro Tips

### Faster Debugging
1. Use **Category Filter** to focus on specific tests
2. Copy error details instead of retyping
3. Use **API Tester** to verify endpoints work
4. Check **Schema Editor** for data structure

### Batch Testing
1. Run all tests daily
2. Export reports for comparison
3. Track which tests fail most often
4. Focus on frequent failures

### Role Testing
1. Test one role at a time
2. Use "Quick Mode" first (faster)
3. Switch to "Full Mode" if issues found
4. Document role-specific issues

### Data Persistence
1. After creating data, refresh page
2. Verify data still there
3. Check calculations are correct
4. Confirm no NaN values

---

## ⚙️ Test Configuration

### Change Test Mode
**Test Agent** → Mode dropdown
- **Quick:** 5-10 min, core features only
- **Full:** 30-60 min, complete coverage
- **Custom:** Select specific tests

### Filter Test Results
**Automated Test Dashboard** → Category dropdown
- Select specific test category
- Show/hide passed tests toggle
- View only failures/warnings

### Auto-Run Tests
**Automated Test Dashboard** → Settings
- Enable auto-run on page load
- Customize which tests run
- Set update frequency

---

## 📈 Performance Expectations

### Load Times
- Dashboard: < 2 seconds
- Student list: < 3 seconds
- Reports: < 4 seconds
- Analytics: < 5 seconds

### API Response
- GET requests: < 500ms ideal, < 1s acceptable
- POST requests: < 1 second
- Large exports: < 5 seconds

### Test Execution
- Quick tests: 30-60 seconds
- Full suite: 4-5 minutes
- Single role: 5-15 minutes

---

## 🔐 Security Quick Check

### Permission Testing
1. **Test Agent** → Select role
2. Run "Navigation & Role Visibility" test
3. Verify user sees only authorized pages
4. Verify user can't access other roles' pages

### API Access
1. **API Tester** → Select protected endpoint
2. Test WITHOUT token → Should get 401
3. Test WITH token → Should get 200
4. Test WRONG role → Should get 403

### Data Isolation
1. Multiple schools in system?
2. Verify school_id in all queries
3. Check student A can't see school B data
4. Verify parent sees only their child

---

## 📞 When Tests Fail

### Step 1: Identify
- Which test failed?
- What category?
- What's the error?

### Step 2: Understand
- Click test to see details
- Read suggested fix
- Check error message

### Step 3: Locate
- Use suggested fix to find file
- Open file in editor
- Find problem code

### Step 4: Debug
- Use API Tester for API issues
- Use browser DevTools for frontend
- Check logs for backend

### Step 5: Fix
- Apply suggested fix
- Test locally
- Rebuild

### Step 6: Verify
- Run failing test again
- Verify it now passes
- Run full suite to ensure no regression

---

## 🎓 Documentation Links

| Document | Purpose | Length |
|---|---|---|
| DEVELOPER_TOOLS_GUIDE.md | Complete tool reference | 300+ lines |
| RUNTIME_TESTING_GUIDE.md | Step-by-step testing | 400+ lines |
| TESTING_ENHANCEMENTS_SUMMARY.md | What changed | 250+ lines |
| **This File** | Quick reference | 1 page |

**All files in:** Root directory of project

---

## ✅ Daily Verification Checklist

**Every Morning:**
- [ ] Run Automated Test Dashboard
- [ ] Check for ❌ FAIL results
- [ ] If any failures, investigate
- [ ] Document any issues
- [ ] Fix critical issues
- [ ] Verify fixes with test re-run

**Before Deployment:**
- [ ] All 40+ tests pass
- [ ] No errors in console
- [ ] Performance metrics good
- [ ] All roles tested
- [ ] Workflows complete
- [ ] Data persists correctly

**After Deployment:**
- [ ] Run full test suite
- [ ] Verify in production
- [ ] Check user reports
- [ ] Address any issues
- [ ] Document fixes
- [ ] Update tests if needed

---

## 🚨 Critical Failures

### Must Fix Immediately
- ❌ API Health → API is down
- ❌ Auth → Users can't login
- ❌ CRUD → Data can't be created
- ❌ Security → Unauthorized access possible

### Can Fix Soon
- ⚠️ Performance → Page slow
- ⚠️ Rendering → Data displays wrong
- ⚠️ Workflow → Process has issue

---

## 📱 Test Across Devices

### Browser Testing
- [ ] Chrome (latest)
- [ ] Firefox (latest)
- [ ] Safari (latest)
- [ ] Edge (latest)

### Mobile Testing
- [ ] Tablet (iPad size)
- [ ] Mobile phone (375px width)
- [ ] Landscape orientation
- [ ] Touch interactions

---

## Last Updated
January 2024

## Version
2.0.0

## Status
✅ Production Ready

---

**Keep this card handy for quick reference!**

Print this page and keep at your desk for quick troubleshooting reference.
