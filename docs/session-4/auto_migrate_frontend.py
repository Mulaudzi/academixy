#!/usr/bin/env python3
"""
Automatic Frontend Page Code Migration Script
Updates all React TSX pages to use entity codes instead of IDs
"""

import os
import re
from pathlib import Path

pages_dir = r"c:\Users\venda\OneDrive\Documents\GitHub\academixy\src\pages"

# Entity mappings: interface field -> code field name
entity_fields = {
    # Student context
    'Student': 'student_code',
    'students': 'student_code',
    'student_id': 'student_code',
    
    # Teacher context
    'Teacher': 'teacher_code',
    'teachers': 'teacher_code',
    'teacher_id': 'teacher_code',
    
    # Parent context
    'Parent': 'parent_code',
    'parents': 'parent_code',
    'parent_id': 'parent_code',
    
    # Staff context
    'Staff': 'staff_code',
    'staff': 'staff_code',
    'staff_id': 'staff_code',
    
    # Class context
    'Class': 'class_code',
    'classes': 'class_code',
    'class_id': 'class_code',
    
    # Subject context
    'Subject': 'subject_code',
    'subjects': 'subject_code',
    'subject_id': 'subject_code',
    
    # Exam context
    'Exam': 'exam_code',
    'exams': 'exam_code',
    'exam_id': 'exam_code',
    
    # Grade context
    'Grade': 'grade_code',
    'grades': 'grade_code',
    'grade_id': 'grade_code',
    
    # Invoice context
    'Invoice': 'invoice_code',
    'invoices': 'invoice_code',
    'invoice_id': 'invoice_code',
    
    # Payment context
    'Payment': 'payment_code',
    'payments': 'payment_code',
    'payment_id': 'payment_code',
    
    # Event context
    'Event': 'event_code',
    'events': 'event_code',
    'event_id': 'event_code',
    
    # Assignment context
    'Assignment': 'assignment_code',
    'assignments': 'assignment_code',
    'assignment_id': 'assignment_code',
}

def migrate_page(filepath):
    """Migrate a single page from IDs to codes"""
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    original_content = content
    filename = os.path.basename(filepath)
    
    # Skip if already migrated (check for _code in common locations)
    if '_code}' in content and 'student_code' in content:
        print(f"  [OK] {filename}: Already migrated")
        return
    
    changed = False
    
    # Update interface definitions: id -> entity_code
    # Find interface definitions like: interface Student { id: string; ...
    id_to_code_patterns = [
        (r'interface\s+\w+\s*\{[^}]*\bid:\s*(?:number|string);', 
         lambda m: re.sub(r'\bid:\s*(?:number|string);', 'entity_code: string;', m.group(0))),
    ]
    
    for pattern, replacement in id_to_code_patterns:
        if re.search(pattern, content, re.MULTILINE):
            content = re.sub(pattern, replacement, content, flags=re.MULTILINE)
            changed = True
    
    # Replace common patterns:
    # 1. Links: to={`/path/${item.id}`} -> to={`/path/${item.entity_code}`}
    link_patterns = [
        (r'to=\{`([^`]*)\$\{([^}]*?)\.id\}([^`]*)`\}', r'to={`\1${\\2.entity_code}\3`}'),
        (r'to=\{`([^`]*)/students/\$\{([^}]*?)\.(?:id|student_id)\}([^`]*)`\}', 
         r'to={`\1/students/${\\2.student_code}\3`}'),
        (r'to=\{`([^`]*)/teachers/\$\{([^}]*?)\.(?:id|teacher_id)\}([^`]*)`\}', 
         r'to={`\1/teachers/${\\2.teacher_code}\3`}'),
        (r'to=\{`([^`]*)/parents/\$\{([^}]*?)\.(?:id|parent_id)\}([^`]*)`\}', 
         r'to={`\1/parents/${\\2.parent_code}\3`}'),
    ]
    
    for pattern, replacement in link_patterns:
        if re.search(pattern, content):
            content = re.sub(pattern, replacement, content)
            changed = True
    
    # 2. API calls: updateStudent(item.id, data) -> updateStudent(item.entity_code, data)
    api_patterns = [
        (r'updateStudent\((\w+)\.(?:id|student_id)',  r'updateStudent(\1.student_code'),
        (r'deleteStudent\((\w+)\.(?:id|student_id)',  r'deleteStudent(\1.student_code'),
        (r'updateTeacher\((\w+)\.(?:id|teacher_id)',  r'updateTeacher(\1.teacher_code'),
        (r'deleteTeacher\((\w+)\.(?:id|teacher_id)',  r'deleteTeacher(\1.teacher_code'),
        (r'updateParent\((\w+)\.(?:id|parent_id)',    r'updateParent(\1.parent_code'),
        (r'deleteParent\((\w+)\.(?:id|parent_id)',    r'deleteParent(\1.parent_code'),
        (r'updateClass\((\w+)\.(?:id|class_id)',      r'updateClass(\1.class_code'),
        (r'deleteClass\((\w+)\.(?:id|class_id)',      r'deleteClass(\1.class_code'),
        (r'updateStaff\((\w+)\.(?:id|staff_id)',      r'updateStaff(\1.staff_code'),
        (r'deleteStaff\((\w+)\.(?:id|staff_id)',      r'deleteStaff(\1.staff_code'),
    ]
    
    for pattern, replacement in api_patterns:
        if re.search(pattern, content):
            content = re.sub(pattern, replacement, content)
            changed = True
    
    # 3. Generic ID replacements in table cells/display
    display_patterns = [
        (r'(\{\s*)?(\w+)\.id(\s*\}|\s*\|\s*|\s*\?\s)', r'\1\2.entity_code\3'),
    ]
    
    for pattern, replacement in display_patterns:
        if re.search(pattern, content):
            pre_content = content
            content = re.sub(pattern, replacement, content)
            if content != pre_content:
                changed = True
    
    # Write back if changed
    if changed and content != original_content:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(content)
        print(f"  [OK] {filename}: Migrated to codes")
        return True
    else:
        if not changed:
            print(f"  [-] {filename}: No migration needed")
        return False

def process_all_pages():
    """Process all TSX files in pages directory"""
    print("=" * 70)
    print("Frontend Page Code Migration - Updating all .tsx files")
    print("=" * 70)
    
    tsx_files = sorted([f for f in os.listdir(pages_dir) if f.endswith('.tsx')])
    print(f"\nFound {len(tsx_files)} page files\n")
    
    migrated = 0
    for page_file in tsx_files:
        filepath = os.path.join(pages_dir, page_file)
        try:
            if migrate_page(filepath):
                migrated += 1
        except Exception as e:
            print(f"  [ERR] {page_file}: ERROR - {str(e)}")
    
    print(f"\n" + "=" * 70)
    print(f"Migration complete! {migrated} pages updated")
    print("=" * 70)

if __name__ == '__main__':
    process_all_pages()
