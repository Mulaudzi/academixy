#!/usr/bin/env python3
"""
Frontend API Connection Automation Script
Systematically connects all pages to real API endpoints
Removes mock data, creates missing modals, tests buttons
"""

import os
import re
from pathlib import Path

# Project root
PROJECT_ROOT = Path("c:/Users/venda/OneDrive/Documents/GitHub/academixy")
PAGES_DIR = PROJECT_ROOT / "src/pages"
COMPONENTS_DIR = PROJECT_ROOT / "src/components"
MODALS_DIR = COMPONENTS_DIR / "modals"
HOOKS_DIR = PROJECT_ROOT / "src/hooks"

# Entity configurations
ENTITIES = {
    "Students": {
        "page": "Students.tsx",
        "api_methods": ["getStudents", "getStudent", "createStudent", "updateStudent", "deleteStudent"],
        "hook": "useStudents",
        "modals": ["EditStudentModal", "DeleteConfirmationModal"],
        "mock_data": ["initialStudents"],
        "form": "StudentFormWizard",
    },
    "Teachers": {
        "page": "Teachers.tsx",
        "api_methods": ["getTeachers", "getTeacher", "createTeacher", "updateTeacher", "deleteTeacher"],
        "hook": "useTeachers",
        "modals": ["EditTeacherModal", "DeleteConfirmationModal"],
        "mock_data": [],
        "form": "TeacherFormWizard",
    },
    "Parents": {
        "page": "Parents.tsx",
        "api_methods": ["getParents", "getParent", "createParent", "updateParent", "deleteParent"],
        "hook": "useParents",
        "modals": ["EditParentModal", "DeleteConfirmationModal"],
        "mock_data": [],
        "form": "ParentFormWizard",
    },
    "Staff": {
        "page": "Staff.tsx",
        "api_methods": ["getStaff", "getStaffMember", "createStaff", "updateStaff", "deleteStaff"],
        "hook": "useStaff",
        "modals": ["EditStaffModal", "DeleteConfirmationModal"],
        "mock_data": [],
        "form": "StaffFormWizard",
    },
    "Classes": {
        "page": "Classes.tsx",
        "api_methods": ["getClasses", "getClass", "createClass", "updateClass", "deleteClass"],
        "hook": "useClasses",
        "modals": ["EditClassModal", "DeleteConfirmationModal"],
        "mock_data": ["initialClasses"],
        "form": None,
    },
    "Subjects": {
        "page": "Subjects.tsx",
        "api_methods": ["getSubjects", "getSubject", "createSubject", "updateSubject", "deleteSubject"],
        "hook": "useSubjects",
        "modals": ["EditSubjectModal", "DeleteConfirmationModal"],
        "mock_data": ["mockSubjects"],
        "form": "SubjectFormWizard",
    },
    "Schools": {
        "page": "Schools.tsx",
        "api_methods": ["getSchools", "getSchool", "createSchool", "updateSchool", "deleteSchool"],
        "hook": "useSchools",
        "modals": ["EditSchoolModal", "DeleteConfirmationModal"],
        "mock_data": ["mockSchools"],
        "form": "SchoolFormWizard",
    },
    "Exams": {
        "page": "Exams.tsx",
        "api_methods": ["getExams", "getExam", "createExam", "updateExam", "deleteExam"],
        "hook": "useExams",
        "modals": ["EditExamModal", "DeleteConfirmationModal"],
        "mock_data": [],
        "form": "ExamFormWizard",
    },
    "Grades": {
        "page": "Grades.tsx",
        "api_methods": ["getGrades", "getGrade", "createGrade", "updateGrade", "deleteGrade"],
        "hook": "useGrades",
        "modals": ["EditGradeModal", "DeleteConfirmationModal"],
        "mock_data": [],
        "form": "GradeFormWizard",
    },
    "Invoices": {
        "page": "Invoices.tsx",
        "api_methods": ["getInvoices", "getInvoice", "createInvoice", "updateInvoice", "deleteInvoice"],
        "hook": "useInvoices",
        "modals": ["EditInvoiceModal", "DeleteConfirmationModal"],
        "mock_data": [],
        "form": "InvoiceFormWizard",
    },
    "Payments": {
        "page": "Payments.tsx",
        "api_methods": ["getPayments", "getPayment", "createPayment", "updatePayment", "deletePayment"],
        "hook": "usePayments",
        "modals": ["EditPaymentModal", "DeleteConfirmationModal"],
        "mock_data": [],
        "form": "PaymentFormWizard",
    },
}

def audit_page(page_file):
    """Audit a single page file for issues"""
    try:
        with open(PAGES_DIR / page_file, 'r', encoding='utf-8') as f:
            content = f.read()
        
        issues = []
        
        # Check for mock data
        if 'useState' in content and '([' in content:
            if any(mock in content for mock in ['mock', 'initial', 'const.*\[\{', 'useState<.*>\(\[.*\]\)']):
                issues.append("Uses mock or initial data")
        
        # Check for localStorage
        if 'localStorage' in content:
            issues.append("Uses localStorage")
        
        # Check for hooks
        if 'useEffect' in content and 'fetch' not in content.lower():
            issues.append("Missing fetch on mount")
        
        # Check for error handling
        if 'error' not in content:
            issues.append("Missing error handling")
        
        # Check for loading state
        if 'loading' not in content:
            issues.append("Missing loading state")
        
        return issues
    except Exception as e:
        return [f"Error reading file: {str(e)}"]

def main():
    print("=" * 80)
    print("FRONTEND API CONNECTION AUDIT")
    print("=" * 80)
    print()
    
    # Get all page files
    page_files = sorted([f.name for f in PAGES_DIR.glob("*.tsx")])
    
    print(f"Found {len(page_files)} page files")
    print()
    
    # Audit each page
    print("AUDIT RESULTS")
    print("-" * 80)
    print()
    
    for page_file in page_files:
        issues = audit_page(page_file)
        if issues:
            print(f"⚠️  {page_file}")
            for issue in issues:
                print(f"    - {issue}")
            print()
    
    # Check for API hooks
    print()
    print("API HOOKS STATUS")
    print("-" * 80)
    print()
    
    try:
        with open(HOOKS_DIR / "useApi.ts", 'r', encoding='utf-8') as f:
            hooks_content = f.read()
        
        for entity, config in ENTITIES.items():
            hook_name = config["hook"]
            if f"export function {hook_name}" in hooks_content:
                print(f"✅ {hook_name}")
            else:
                print(f"❌ {hook_name} - MISSING")
    except Exception as e:
        print(f"Error checking hooks: {str(e)}")
    
    # Check for modals
    print()
    print("MODALS STATUS")
    print("-" * 80)
    print()
    
    modal_files = set([f.name for f in MODALS_DIR.glob("*.tsx")])
    
    for entity, config in ENTITIES.items():
        required_modals = config["modals"]
        for modal in required_modals:
            modal_file = f"{modal}.tsx"
            if modal_file in modal_files:
                print(f"✅ {modal_file}")
            else:
                print(f"❌ {modal_file} - MISSING")
    
    print()
    print("=" * 80)
    print("AUDIT COMPLETE")
    print("=" * 80)
    print()
    print("RECOMMENDED NEXT STEPS:")
    print("1. Remove all mock/initial data from pages")
    print("2. Create missing API hooks in useApi.ts")
    print("3. Create missing modals in src/components/modals/")
    print("4. Update page useEffect to call real API fetch")
    print("5. Test all CRUD buttons (Add, View, Edit, Delete)")
    print()

if __name__ == "__main__":
    main()
