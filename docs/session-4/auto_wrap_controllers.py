#!/usr/bin/env python3
"""
Automatic Controller Wrapping Script
Wraps all PHP controllers with ApiResponse wrapper
"""

import os
import re
from pathlib import Path

controllers_dir = r"c:\Users\venda\OneDrive\Documents\GitHub\academixy\api\controllers"
entity_map = {
    'AdmissionController': 'admissions',
    'AlumniController': 'alumni',
    'AssignmentController': 'assignments',
    'AttendanceController': 'attendance',
    'ChatController': 'chats',
    'ClassController': 'classes',
    'CommunicationController': 'communications',
    'DisciplineController': 'discipline',
    'EventController': 'events',
    'ExamController': 'exams',
    'ExportController': 'exports',
    'GradeController': 'grades',
    'HealthController': 'health',
    'InvoiceController': 'invoices',
    'LibraryController': 'libraries',
    'NotificationController': 'notifications',
    'ParentController': 'parents',
    'PaymentController': 'payments',
    'PayrollController': 'payroll',
    'ReportController': 'reports',
    'StaffController': 'staff',
    'StudentController': 'students',
    'SubjectController': 'subjects',
    'SystemHealthController': 'systems',
    'TasksController': 'tasks',
    'TeacherController': 'teachers',
    'TimetableController': 'timetables',
    'TransportController': 'transports',
    'UploadController': 'uploads',
    'UserManagementController': 'users',
}

def add_imports(content, filename):
    """Add ApiResponse and IdentifierService imports if not present"""
    if 'require_once __DIR__ . \'/../services/ApiResponse.php\'' not in content:
        # Find the class declaration
        class_pattern = r'(class\s+\w+\s*\{)'
        content = re.sub(
            r'(require_once.*?\n)',
            lambda m: m.group(1) if m.group(1).count('require') > 0 else m.group(1),
            content,
            count=1
        )
        
        # Add imports after last require_once
        last_require = content.rfind('require_once')
        if last_require > 0:
            end_of_line = content.find('\n', last_require)
            if 'ApiResponse' not in content:
                content = content[:end_of_line+1] + "require_once __DIR__ . '/../services/ApiResponse.php';\n" + content[end_of_line+1:]
            if 'IdentifierService' not in content:
                content = content[:end_of_line+1] + "require_once __DIR__ . '/../services/IdentifierService.php';\n" + content[end_of_line+1:]
    
    return content

def get_entity_name(filename):
    """Get entity name from controller filename"""
    classname = filename.replace('.php', '')
    return entity_map.get(classname, classname.lower())

def wrap_success_calls(content, entity_name):
    """Replace $this->success() calls with ApiResponse wrappers"""
    
    # Pattern 1: $this->success([ ... 'items' => ... 'pagination' => ... ]) - Paginated
    pagination_pattern = r"return\s+\$this->success\s*\(\s*\[\s*['\"]?(?:items|records|data)['\"]?\s*=>\s*\$([a-zA-Z_]\w*),?\s*['\"]?(?:meta|pagination)['\"]?\s*=>"
    if re.search(pagination_pattern, content):
        content = re.sub(
            r"return\s+\$this->success\s*\(\s*\[\s*(['\"]?)(?:items|records|data)['\"]?\1\s*=>\s*\$([a-zA-Z_]\w*),?\s*(['\"]?)(?:meta|pagination)['\"]?\3\s*=>\s*\[[\s\S]*?\]\s*\]\s*\);",
            lambda m: f"return ApiResponse::paginated(\n            ApiResponse::addCodesToRecords(${m.group(2)}, '{entity_name}'),\n            $total,\n            $page,\n            $limit\n        );",
            content,
            count=1
        )
    
    # Pattern 2: $this->success($var, ...) - Single object
    single_pattern = r"return\s+\$this->success\s*\(\s*\$(\w+)\s*,\s*['\"][^'\"]*['\"](?:\s*,\s*\d+)?\s*\);"
    content = re.sub(
        single_pattern,
        lambda m: f"return ApiResponse::wrap(${m.group(1)}, '{entity_name}');",
        content
    )
    
    # Pattern 3: $this->success($var) - Single object without message
    simple_pattern = r"return\s+\$this->success\s*\(\s*\$(\w+)\s*\);"
    content = re.sub(
        simple_pattern,
        lambda m: f"return ApiResponse::wrap(${m.group(1)}, '{entity_name}');",
        content
    )
    
    # Pattern 4: $this->success([...]) - Array return
    array_pattern = r"return\s+\$this->success\s*\(\s*\[\s*(['\"]?)(\w+)['\"]?\1\s*=>"
    content = re.sub(
        array_pattern,
        lambda m: f"return ApiResponse::wrap(['{m.group(2)}' =>",
        content
    )
    
    return content

def process_controller(filepath):
    """Process a single controller file"""
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    filename = os.path.basename(filepath).replace('.php', '')
    entity_name = get_entity_name(filename)
    
    # Add imports
    content = add_imports(content, filename)
    
    # Skip if already wrapped
    if 'ApiResponse::' in content and 'return ApiResponse::wrap' in content:
        print(f"[OK] {filename}: Already wrapped")
        return
    
    # Wrap success calls
    original_content = content
    content = wrap_success_calls(content, entity_name)
    
    # Write back
    if content != original_content:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(content)
        print(f"[OK] {filename}: Wrapped for '{entity_name}'")
    else:
        print(f"[-] {filename}: No changes needed")

def main():
    """Main execution"""
    print("=" * 60)
    print("Automatic Controller ApiResponse Wrapping")
    print("=" * 60)
    
    controller_files = sorted([f for f in os.listdir(controllers_dir) if f.endswith('Controller.php')])
    print(f"\nFound {len(controller_files)} controllers\n")
    
    for controller in controller_files:
        filepath = os.path.join(controllers_dir, controller)
        try:
            process_controller(filepath)
        except Exception as e:
            print(f"[ERR] {controller}: ERROR - {str(e)}")
    
    print("\n" + "=" * 60)
    print("Migration complete!")
    print("=" * 60)

if __name__ == '__main__':
    main()
