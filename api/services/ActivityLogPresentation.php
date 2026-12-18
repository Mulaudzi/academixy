<?php

/** Format recorded audit fields without inventing missing information. */
function presentActivityLog(array $row): array {
    $action = trim((string)($row['action'] ?? ''));
    if ($action === '' || strtolower($action) === 'unknown') {
        $action = trim((string)($row['action_type'] ?? ''));
    }
    $special = [
        'login_success' => 'Signed in', 'login_failed' => 'Sign-in failed',
        'login_blocked' => 'Sign-in blocked', 'logout' => 'Signed out',
        'school_test_role' => 'Entered school test role', 'impersonate' => 'Impersonated user',
        'password_change' => 'Changed password', 'password_reset_request' => 'Requested password reset',
        'password_reset_complete' => 'Reset password', 'email_verified' => 'Verified email address',
    ];
    $labels = ['staff' => 'staff member', 'driver incident' => 'driver incident'];
    $verbs = ['create' => 'Created', 'created' => 'Created', 'update' => 'Updated', 'updated' => 'Updated', 'delete' => 'Deleted', 'deleted' => 'Deleted', 'view' => 'Viewed', 'viewed' => 'Viewed', 'export' => 'Exported', 'exported' => 'Exported'];
    $parts = preg_split('/[._]+/', strtolower($action), -1, PREG_SPLIT_NO_EMPTY);
    $last = $parts ? end($parts) : '';
    if (isset($special[$action])) {
        $label = $special[$action];
    } elseif (isset($verbs[$last]) && count($parts) > 1) {
        array_pop($parts);
        $subject = implode(' ', $parts);
        $label = $verbs[$last].' '.($labels[$subject] ?? $subject);
    } else {
        $label = $action !== '' && strtolower($action) !== 'unknown' ? ucfirst(str_replace(['_', '.'], ' ', $action)) : 'Action not recorded';
    }
    $details = trim((string)($row['details'] ?? '')) ?: trim((string)($row['description'] ?? ''));
    if ($details === '' && isset($special[$action])) {
        $old = json_decode((string)($row['old_values'] ?? ''), true);
        if (is_array($old) && is_string($old['details'] ?? null)) $details = trim($old['details']);
    }
    $type = trim((string)($row['entity_type'] ?? ''));
    $id = $row['entity_id'] ?? null;
    $typeLabel = str_replace('_', ' ', $type);
    $typeLabel = $labels[$typeLabel] ?? $typeLabel;
    $record = $typeLabel !== '' ? ucfirst($typeLabel).($id !== null && $id !== '' ? ' #'.$id : '') : ($id !== null && $id !== '' ? 'Record #'.$id : 'Not recorded');
    $row['action_display'] = $label;
    $row['record_display'] = $details !== '' ? $details.($id !== null && $id !== '' ? ' ('.$record.')' : '') : $record;
    unset($row['old_values'], $row['details'], $row['description']);
    return $row;
}
